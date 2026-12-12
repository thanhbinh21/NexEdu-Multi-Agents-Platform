'use server';

import { callApi } from '@/lib/server/api-client';
import { getCreatorQaInboxAction } from './qa';
import { listCreatorLearningPathsAction, listCreatorLearningPathFeedbackThreadsAction } from './creator-learning-path';
import { getInstructorCoursesAction } from './instructor/courses';
import { getCreatorPracticeSubmissionQueueAction } from './creator-practice';
import { getPracticalReviewQueueAction } from './learning';
import type { CreatorWorkItem, CreatorWorkSnapshot, CreatorWorkSource } from '@/lib/creator/work-inbox';

export async function getCreatorWorkInboxAction(): Promise<{ success: boolean; data?: CreatorWorkSnapshot }> {
  const session = await callApi<{ user: { id: string; role: string } }>('/auth/session', { method: 'GET', cache: 'no-store' }, true);
  if (!session.success || session.data?.user.role?.toUpperCase() !== 'CREATOR') return { success: false };
  const creatorId = session.data.user.id;
  const items: CreatorWorkItem[] = [];
  const sources: CreatorWorkSource[] = [];
  const addSource = (group: CreatorWorkSource['group'], label: string, ok: boolean, total = 0, truncated = false) => sources.push({ group, label, ok, total, truncated });
  await Promise.all([
    (async () => {
      const result = await getCreatorQaInboxAction({ bucket: 'needs_reply', sort: 'oldest', limit: 50 });
      if (!result.success || !result.data) { addSource('qa', 'Hỏi & Đáp', false); return; }
      addSource('qa', 'Hỏi & Đáp', true, result.data.pagination.total);
      items.push(...result.data.questions.map(q => ({ id: `qa:${q.id}`, group: 'qa' as const, title: q.title, detail: [q.userName, q.creatorPathTitle, q.lessonTitle || q.courseTitle].filter(Boolean).join(' · '), state: q.state === 'FOLLOW_UP' ? 'Học viên hỏi tiếp' : 'Chờ phản hồi', priority: 'HIGH' as const, createdAt: q.createdAt, href: `/creator/studio/qa?questionId=${encodeURIComponent(q.id)}` })));
    })().catch(() => addSource('qa', 'Hỏi & Đáp', false)),
    (async () => {
      const result = await listCreatorLearningPathsAction();
      if (!result.success || !result.data) { addSource('paths', 'Góp ý lộ trình', false); return; }
      let ok = true;
      const paths = result.data.filter(path => path.creatorId === creatorId && path.status !== 'DELETED');
      const pathItems: CreatorWorkItem[] = [];
      for (let offset = 0; offset < paths.length; offset += 4) {
        await Promise.all(paths.slice(offset, offset + 4).map(async path => {
          const threads = await listCreatorLearningPathFeedbackThreadsAction(path.id);
          if (!threads.success || !threads.data) { ok = false; return; }
          const pending = threads.data.filter(thread => thread.creatorId === creatorId && thread.status === 'WAITING_CREATOR');
          for (const thread of pending) pathItems.push({ id: `feedback:${thread.id}`, group: 'paths', title: thread.subject, detail: path.document.title, state: 'Chờ Creator phản hồi', priority: 'HIGH', href: `/creator/studio/learning-paths/${encodeURIComponent(path.id)}#path-admin-feedback`, createdAt: thread.updatedAt });
          if (!pending.length && ['CHANGES_REQUESTED', 'REJECTED'].includes(path.status)) pathItems.push({ id: `path:${path.id}`, group: 'paths', title: path.document.title, detail: path.latestSubmission?.reason || 'Xem yêu cầu chỉnh sửa lộ trình.', state: 'Cần chỉnh sửa', priority: 'HIGH', href: `/creator/studio/learning-paths/${encodeURIComponent(path.id)}`, createdAt: path.updatedAt });
        }));
      }
      items.push(...pathItems); addSource('paths', 'Góp ý lộ trình', ok, pathItems.length);
    })().catch(() => addSource('paths', 'Góp ý lộ trình', false)),
    (async () => {
      const result = await getInstructorCoursesAction();
      if (!result.success || !result.data) { addSource('content', 'Nội dung cần sửa', false); return; }
      const content = result.data.filter(course => course.instructorId === creatorId && course.status !== 'ARCHIVED' && ['CHANGES_REQUESTED', 'REJECTED'].includes(course.reviewStatus || ''));
      addSource('content', 'Nội dung cần sửa', true, content.length);
      items.push(...content.map(course => ({ id: `content:${course.id}`, group: 'content' as const, title: course.title, detail: course.latestSubmission?.reason || 'Xem yêu cầu bổ sung hoặc chỉnh sửa nội dung.', state: 'Cần chỉnh sửa', priority: 'NORMAL' as const, createdAt: course.updatedAt || course.createdAt, href: `/creator/studio/${course.creatorResourceKind === 'CONTENT' ? 'contents' : 'courses'}/${encodeURIComponent(course.id)}` })));
    })().catch(() => addSource('content', 'Nội dung cần sửa', false)),
    (async () => {
      const submissions: CreatorWorkItem[] = [];
      let cursor: string | null = null; const seen = new Set<string>();
      do {
        const result = await getCreatorPracticeSubmissionQueueAction({ status: 'SUBMITTED', limit: 50, cursor });
        if (!result.success || !result.data) { addSource('practice', 'Bài thực hành', false); return; }
        for (const item of result.data.items) submissions.push({ id: `practice:${item.id}`, group: 'practice', title: item.practiceTitle, detail: [item.learnerName, item.courseTitle].filter(Boolean).join(' · '), state: 'Chờ chấm', priority: 'NORMAL', createdAt: item.submittedAt, href: `/creator/studio/reviews?submissionId=${encodeURIComponent(item.id)}` });
        cursor = result.data.nextCursor;
        if (cursor && seen.has(cursor)) throw new Error('Repeated queue cursor');
        if (cursor) seen.add(cursor);
      } while (cursor);
      items.push(...submissions); addSource('practice', 'Bài thực hành', true, submissions.length);
    })().catch(() => addSource('practice', 'Bài thực hành', false)),
    (async () => {
      const result = await getPracticalReviewQueueAction(50);
      if (!result.success || !result.data) { addSource('practice', 'Đánh giá theo rubric', false); return; }
      addSource('practice', 'Đánh giá theo rubric', true, result.data.length, result.data.length === 50);
      items.push(...result.data.map(item => ({ id: `rubric:${item.id}`, group: 'practice' as const, title: item.task.title, detail: 'Bài thực hành theo rubric', state: 'Chờ chấm', priority: 'NORMAL' as const, createdAt: item.submittedAt, href: '/creator/studio/reviews#rubric-reviews' })));
    })().catch(() => addSource('practice', 'Đánh giá theo rubric', false)),
  ]);
  items.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'HIGH' ? -1 : 1) || a.createdAt.localeCompare(b.createdAt));
  return { success: true, data: { items, sources, capturedAt: new Date().toISOString() } };
}
