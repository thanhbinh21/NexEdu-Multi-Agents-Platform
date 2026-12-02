'use client';

import { useEffect, useState } from 'react';
import { listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { getCourseByIdAction } from '@/app/actions/instructor/courses';
import type { CourseDto } from '@/app/actions/instructor/types';
import { SoftSelect } from '@/components/ui/soft-select';
import { Button } from '@/components/ui/button';
import { scheduleTask } from '@/lib/schedule-task';

export function QaContextFilters({ enabled, courseId, creatorPathId, courseVersionId, lessonId, onChange }: {
  enabled: boolean;
  courseId: string;
  creatorPathId: string;
  courseVersionId: string;
  lessonId: string;
  onChange: (filters: { creatorPathId: string; courseVersionId: string; lessonId: string }) => void;
}) {
  const [paths, setPaths] = useState<Array<{ id: string; title: string }> | null>(null);
  const [course, setCourse] = useState<CourseDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const cancel = scheduleTask(() => {
      setFailed(false);
      const pending = [listCreatorLearningPathsAction().then((result) => { if (!active) return; if (result.success && result.data) setPaths(result.data.map((path) => ({ id: path.id, title: path.document.title }))); else setFailed(true); })];
      if (courseId) pending.push(getCourseByIdAction(courseId).then((result) => { if (!active) return; if (result.success && result.data) setCourse(result.data); else setFailed(true); }));
      else setCourse(null);
      void Promise.all(pending).catch(() => { if (active) setFailed(true); });
    });
    return () => { active = false; cancel(); };
  }, [enabled, courseId, attempt]);
  const versions = course?.id === courseId ? course.publishedVersions ?? [] : [];
  const activeLessons = course?.id === courseId
    ? (versions.find((version) => version.id === (courseVersionId || course.activeVersionId))?.lessons ?? []) : [];
  return <div className="flex flex-col gap-3">
    <SoftSelect aria-label="Lọc lộ trình Creator" size="sm" value={creatorPathId} options={[{ value: '', label: 'Tất cả lộ trình' }, ...(paths ?? []).map((path) => ({ value: path.id, label: path.title }))]} onValueChange={(value) => onChange({ creatorPathId: value, courseVersionId: '', lessonId: '' })} />
    <SoftSelect aria-label="Lọc phiên bản" size="sm" value={courseVersionId} disabled={!courseId} options={[{ value: '', label: courseId ? 'Tất cả phiên bản' : 'Chọn khóa học trước' }, ...versions.map((version) => ({ value: version.id, label: `Phiên bản ${version.versionNumber} · ${version.title}` }))]} onValueChange={(value) => onChange({ creatorPathId, courseVersionId: value, lessonId: '' })} />
    <SoftSelect aria-label="Lọc bài học" size="sm" value={lessonId} disabled={!courseId || !activeLessons.length} options={[{ value: '', label: 'Tất cả bài học' }, ...activeLessons.map((lesson) => ({ value: lesson.id, label: lesson.title }))]} onValueChange={(value) => onChange({ creatorPathId, courseVersionId, lessonId: value })} />
    {failed ? <p role="alert" className="text-xs text-muted-foreground">Chưa tải được danh mục bộ lọc. <Button size="sm" variant="ghost" onClick={() => setAttempt((value) => value + 1)}>Thử lại</Button></p> : null}
  </div>;
}
