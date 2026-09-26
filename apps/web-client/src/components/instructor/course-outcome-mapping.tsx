'use client';

import { useEffect, useState } from 'react';
import type { CourseOutcomeMapping } from '@lms/types';
import { listPublishedCourseAssessmentsAction } from '@/app/actions/assessment';
import { Button } from '@/components/ui/button';

export function CourseOutcomeMappingEditor({ courseId, outcomes, lessons, value, onChange, revision }: {
  courseId: string;
  outcomes: string[];
  lessons: Array<{ id: string; title: string }>;
  value: CourseOutcomeMapping[];
  onChange: (mappings: CourseOutcomeMapping[]) => void;
  revision: number;
}) {
  const [assessments, setAssessments] = useState<Array<{ id: string; title: string; versionNumber: number }>>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void listPublishedCourseAssessmentsAction(courseId).then((result) => {
      if (!active) return;
      if (result.success && result.data) setAssessments(result.data.filter((item) => item.purpose === 'COURSE_COMPLETION'));
      else setError(result.message || 'Không tải được bài đánh giá.');
    }).catch(() => { if (active) setError('Không tải được bài đánh giá.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, revision, retry]);

  const toggle = (outcome: string, field: 'lessonKeys' | 'assessmentVersionIds', key: string) => {
    const mapping = value.find((item) => item.outcome === outcome) ?? { outcome, lessonKeys: [], assessmentVersionIds: [] };
    const updated = { ...mapping, [field]: mapping[field].includes(key) ? mapping[field].filter((item) => item !== key) : [...mapping[field], key] };
    onChange([...value.filter((item) => item.outcome !== outcome && outcomes.includes(item.outcome)), updated]);
  };

  return <section aria-label="Liên kết kết quả học tập" className="space-y-4">
    <div>
      <h3 className="font-semibold">Nội dung và bằng chứng cho từng kết quả</h3>
      <p className="text-sm text-muted-foreground">Chọn bài học phục vụ kết quả và bài đánh giá kiểm chứng kết quả đó. Người học cần đạt ngưỡng điểm của phiên bản bài đánh giá đã chọn.</p>
    </div>
    {loading ? <p role="status">Đang tải bài đánh giá...</p> : error ? <div role="alert"><p>{error}</p><Button type="button" variant="outline" onClick={() => setRetry((current) => current + 1)}>Thử lại</Button></div> : <>
      {assessments.length === 0 && <p role="status">Chưa có bài đánh giá đã xuất bản. Tạo bài đánh giá ở phần trên để liên kết kết quả.</p>}
      {[...new Set(outcomes)].map((outcome) => {
        const mapping = value.find((item) => item.outcome === outcome);
        return <fieldset key={outcome} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">{outcome}</legend>
          <div className="grid gap-4 md:grid-cols-2">
            <div><p className="text-sm font-semibold">Bài học</p>{lessons.map((lesson) => <label key={lesson.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={mapping?.lessonKeys.includes(`lesson:${lesson.id}`) ?? false} onChange={() => toggle(outcome, 'lessonKeys', `lesson:${lesson.id}`)} />{lesson.title}
            </label>)}</div>
            <div><p className="text-sm font-semibold">Bài đánh giá bắt buộc</p>{assessments.map((assessment) => <label key={assessment.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={mapping?.assessmentVersionIds.includes(assessment.id) ?? false} onChange={() => toggle(outcome, 'assessmentVersionIds', assessment.id)} />{assessment.title} · v{assessment.versionNumber}
            </label>)}</div>
          </div>
          {(!mapping?.lessonKeys.length || !mapping.assessmentVersionIds.length) && <p className="text-sm text-red-700">Cần chọn ít nhất một bài học và một bài đánh giá cho kết quả này.</p>}
        </fieldset>;
      })}
    </>}
  </section>;
}
