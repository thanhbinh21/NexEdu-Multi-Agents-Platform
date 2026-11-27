import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';

const PREFIX = 'nexedu-canonical';
const developmentTargets = resolveDevelopmentTargets();
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));
const now = new Date('2026-09-22T09:00:00.000Z');
const day = (daysAgo: number, hours = 0) => new Date(now.getTime() - (daysAgo * 24 + hours) * 3600_000);

function databaseUrl(service: string): string {
  const target = targetByService.get(service);
  if (!target) throw new Error(`Missing verified development database target for ${service}-service`);
  return target.connectionString;
}

const auth = new AuthPrisma({ datasources: { db: { url: databaseUrl('auth') } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: databaseUrl('course') } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: databaseUrl('learning') } } }) as any;
const id = (suffix: string) => `${PREFIX}-community-${suffix}`;

async function main() {
  await verifyDevelopmentTargets(developmentTargets);
  const learners = await auth.user.findMany({ where: { id: { startsWith: `${PREFIX}-student-` }, role: 'STUDENT', status: 'ACTIVE' }, orderBy: { id: 'asc' }, take: 6 });
  const creators = await auth.user.findMany({ where: { id: { startsWith: `${PREFIX}-creator` }, role: 'CREATOR', status: 'ACTIVE' }, orderBy: { id: 'asc' }, take: 3 });
  const courses = await course.course.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'asc' }, take: 6 });
  const news = await course.technologyOpportunity.findMany({ where: { status: 'PUBLISHED', isHidden: false }, orderBy: { publishedAt: 'desc' }, take: 6 });
  const publicRaceUnits = await course.learningUnit.findMany({ where: { key: 'WEB_API_REQUEST_RACE', courseId: null }, select: { id: true } });
  const editorialUpdates = await course.technologyOpportunity.findMany({ where: { status: 'PUBLISHED', isHidden: false, contentType: 'EDITORIAL' }, orderBy: { publishedAt: 'desc' } });
  const mappedUpdate = editorialUpdates.find((item: any) => Array.isArray(item.learningUnitIds)
    && item.learningUnitIds.length > 0
    && Array.isArray(item.goalKeys) && item.goalKeys.includes('TECHNOLOGY_UPDATE')
    && Array.isArray(item.conceptKeys) && item.conceptKeys.includes('REQUEST_RACE'));
  if (learners.length < 6 || creators.length < 3 || courses.length < 3 || news.length < 1) {
    throw new Error('Community seed requires canonical users, courses and at least one published news opportunity');
  }
  if (publicRaceUnits.length === 0 || !mappedUpdate) throw new Error('Community seed requires published public request-race learning and its TECHNOLOGY_UPDATE editorial. Publish canonical content before seeding community.');

  const topics = ['typescript', 'frontend', 'backend', 'ai', 'learning', 'career'];
  const replyCounts = [2, 1, 2, 3, 1, 2, 0, 1, 2, 3, 1, 2, 0, 2, 3, 1, 3, 3];
  const mappedQuestion = {
    title: 'Response cũ về muộn đang ghi đè kết quả search mới',
    content: 'Mình gõ từ khóa A rồi đổi sang B trước khi request A hoàn tất. Kết quả B hiện lên trước, nhưng response A về sau lại thay danh sách trên màn hình. Nên chỉ hủy request A hay còn cần kiểm tra context trước khi cập nhật UI? Mình muốn có một cách tái hiện race ổn định để kiểm thử.',
    topicKey: 'REQUEST_RACE',
    tags: ['async', 'request-race'],
  };
  const mappedReplies = [
    'AbortController giúp dừng việc chờ ở client nhưng không thay thế kiểm tra identity. Gán mỗi lần search một request key hoặc sequence riêng; chỉ áp dụng response nếu key đó vẫn là key hiện hành. Khi đổi goal hoặc query, invalidate key cũ trước khi render dữ liệu mới.',
    'Mình kiểm chứng bằng deferred promise: tạo request A rồi B, resolve B trước A và assert danh sách vẫn thuộc B. Cũng đổi context trong lúc chờ để chắc response cũ không đổi URL hay lựa chọn hiện tại.',
  ];
  let replies = 0;
  for (let index = 0; index < 18; index += 1) {
    const contextType = index === 0 ? 'NEWS' : index < 6 ? null : index < 12 ? 'COURSE' : 'NEWS';
    const context = index === 0 ? mappedUpdate : contextType === 'COURSE' ? courses[(index - 6) % courses.length] : contextType === 'NEWS' ? news[(index - 12) % news.length] : null;
    const author = index === 0 ? learners[0] : index % 4 === 0 ? creators[index % creators.length] : learners[index % learners.length];
    const isRetiredPlaceholder = index > 0 && index !== 16 && index !== 17;
    const isHidden = index > 0;
    const isDeleted = index === 17;
    const replyCount = replyCounts[index];
    const title = index === 0 ? mappedQuestion.title : `${contextType === 'NEWS' ? 'Tin công nghệ' : 'Cộng đồng'}: Thảo luận ${topics[index % topics.length]} #${index + 1}`;
    const content = index === 0 ? mappedQuestion.content : `Chủ đề trao đổi ${index + 1}: tổng hợp tình huống thực tế, phương án đã thử và câu hỏi thảo luận về ${topics[index % topics.length]}.`;
    const topicKey = index === 0 ? mappedQuestion.topicKey : topics[index % topics.length];
    const tags = index === 0 ? mappedQuestion.tags : [topics[index % topics.length], 'nexedu'];
    const hiddenReason = index === 16 ? 'Tạm ẩn để kiểm duyệt nội dung' : index === 17 ? 'Bài viết đã được tác giả thu hồi' : isRetiredPlaceholder ? 'Chủ đề thảo luận cũ đã lưu trữ' : null;
    const lockedReason = index === 16 || index === 17 ? 'Đã khóa phản hồi để kiểm duyệt' : isRetiredPlaceholder ? 'Chủ đề cũ đã đóng phản hồi' : null;
    await learning.question.upsert({
      where: { id: id(`thread-${String(index + 1).padStart(2, '0')}`) },
      update: {
        courseId: contextType === 'COURSE' ? context.id : null,
        courseVersionId: null,
        enrollmentId: null,
        userId: author.id,
        title,
        content,
        kind: index % 3 === 0 ? 'QUESTION' : 'DISCUSSION',
        visibility: 'PUBLIC',
        topicKey,
        tags,
        contextType,
        contextId: context?.id ?? null,
        isAnswered: replyCount > 0,
        isHidden,
        hiddenReason,
        deletedAt: isDeleted ? day(1) : null,
        deletedReason: isDeleted ? 'Nội dung đã được thu hồi' : null,
        lockedAt: isHidden ? day(2) : null,
        lockedReason,
        createdAt: day(20 - index),
        updatedAt: day(19 - index),
      },
      create: {
        id: id(`thread-${String(index + 1).padStart(2, '0')}`),
        courseId: contextType === 'COURSE' ? context.id : null,
        courseVersionId: null,
        enrollmentId: null,
        userId: author.id,
        title,
        content,
        kind: index % 3 === 0 ? 'QUESTION' : 'DISCUSSION',
        visibility: 'PUBLIC',
        topicKey,
        tags,
        contextType,
        contextId: context?.id ?? null,
        isAnswered: replyCount > 0,
        isHidden,
        hiddenReason,
        deletedAt: isDeleted ? day(1) : null,
        deletedReason: isDeleted ? 'Nội dung đã được thu hồi' : null,
        lockedAt: isHidden ? day(2) : null,
        lockedReason,
        createdAt: day(20 - index),
        updatedAt: day(19 - index),
      },
    });

    for (let replyIndex = 0; replyIndex < replyCount; replyIndex += 1) {
      const replyAuthor = replyIndex % 3 === 0 ? creators[replyIndex % creators.length] : learners[(index + replyIndex) % learners.length];
      const replyContent = index === 0 ? mappedReplies[replyIndex]! : `Góp ý #${replyIndex + 1} cho thảo luận về ${topics[index % topics.length]}.`;
      await learning.answer.upsert({
        where: { id: id(`reply-${String(index + 1).padStart(2, '0')}-${replyIndex + 1}`) },
        update: { questionId: id(`thread-${String(index + 1).padStart(2, '0')}`), enrollmentId: null, userId: replyAuthor.id, userRole: replyAuthor.role, content: replyContent, isInstructor: replyAuthor.role === 'CREATOR', isHidden: false, deletedAt: null, deletedReason: null, createdAt: day(18 - index, replyIndex), updatedAt: day(18 - index, replyIndex) },
        create: { id: id(`reply-${String(index + 1).padStart(2, '0')}-${replyIndex + 1}`), questionId: id(`thread-${String(index + 1).padStart(2, '0')}`), enrollmentId: null, userId: replyAuthor.id, userRole: replyAuthor.role, content: replyContent, isInstructor: replyAuthor.role === 'CREATOR', createdAt: day(18 - index, replyIndex), updatedAt: day(18 - index, replyIndex) },
      });
      replies += 1;
    }
  }

  const reportThreadId = id('thread-03');
  const reportReplyId = id('reply-03-1');
  await learning.communityReport.upsert({
    where: { id: id('report-open') },
    update: { questionId: reportThreadId, answerId: reportReplyId, reporterId: learners[0].id, reason: 'Nội dung thảo luận cần rà soát lại thông tin kỹ thuật.', status: 'OPEN', resolvedById: null, resolvedAt: null },
    create: { id: id('report-open'), questionId: reportThreadId, answerId: reportReplyId, reporterId: learners[0].id, reason: 'Nội dung thảo luận cần rà soát lại thông tin kỹ thuật.', status: 'OPEN' },
  });
  await learning.communityModerationAction.upsert({
    where: { id: id('moderation-hide') },
    update: { questionId: id('thread-17'), actorId: `${PREFIX}-admin`, action: 'HIDE', reason: 'Ẩn tạm thời trong lúc kiểm duyệt cộng đồng.' },
    create: { id: id('moderation-hide'), questionId: id('thread-17'), actorId: `${PREFIX}-admin`, action: 'HIDE', reason: 'Ẩn tạm thời trong lúc kiểm duyệt cộng đồng.' },
  });
  console.log(JSON.stringify({ seed: id('v1'), seededThreads: 18, publicLearningThreads: 1, retiredPlaceholderThreads: 15, replies, topics: topics.length, standaloneContexts: 5, courseContexts: 6, newsContexts: 7, moderationFixtures: 2 }, null, 2));
}

main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exitCode = 1; }).finally(async () => { await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]); });
