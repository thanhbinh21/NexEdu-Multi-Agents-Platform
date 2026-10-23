'use client';

import { useEffect, useState } from 'react';
import type { CourseOutcomeMapping } from '@lms/types';
import { listPublishedCourseAssessmentsAction } from '@/app/actions/assessment';
import { Button } from '@/components/ui/button';

type AssessmentOption = { id: string; assessmentId: string; title: string; versionNumber: number; items: Array<{ itemKey: string }> };

export function CourseOutcomeMappingEditor(props: Parameters<typeof CourseOutcomeMappingEditorState>[0]) {
  return <CourseOutcomeMappingEditorState key={`${props.courseId}:${props.revision}:${Boolean(props.contentOnly)}`} {...props} />;
}

function CourseOutcomeMappingEditorState({ courseId, outcomes, lessons, value, onChange, revision, contentOnly = false }: {
  courseId: string;
  outcomes: string[];
  lessons: Array<{ id: string; title: string }>;
  value: CourseOutcomeMapping[];
  onChange: (mappings: CourseOutcomeMapping[]) => void;
  revision: number;
  contentOnly?: boolean;
}) {
  const [assessments, setAssessments] = useState<AssessmentOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void listPublishedCourseAssessmentsAction(courseId).then((result) => {
      if (!active) return;
      if (result.success && result.data) {
        setAssessments(result.data.filter((item) => item.purpose === 'COURSE_COMPLETION').map((item) => ({ ...item, items: item.items ?? [] })));
      } else setError(result.message || 'Không tải được bài đánh giá.');
    }).catch(() => { if (active) setError('Không tải được bài đánh giá.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, revision, retry]);

  const saveMapping = (outcome: string, updated: CourseOutcomeMapping) => {
    onChange([...value.filter((item) => item.outcome !== outcome && outcomes.includes(item.outcome)), updated]);
  };

  const toggle = (outcome: string, field: 'lessonKeys' | 'assessmentVersionIds', key: string) => {
    const mapping = value.find((item) => item.outcome === outcome) ?? { outcome, lessonKeys: [], assessmentVersionIds: [], assessmentEvidence: [] };
    const selectedValues = mapping[field];
    const nextValues = selectedValues.includes(key) ? selectedValues.filter((item) => item !== key) : [...selectedValues, key];
    const updated: CourseOutcomeMapping = { ...mapping, [field]: nextValues };
    if (field === 'assessmentVersionIds') {
      const evidence = mapping.assessmentEvidence ?? [];
      updated.assessmentEvidence = nextValues.includes(key)
        ? [...evidence.filter((item) => item.assessmentVersionId !== key), { assessmentVersionId: key, itemKeys: [] }]
        : evidence.filter((item) => item.assessmentVersionId !== key);
    }
    saveMapping(outcome, updated);
  };

  const toggleAssessmentItem = (outcome: string, assessmentVersionId: string, itemKey: string) => {
    const mapping = value.find((item) => item.outcome === outcome) ?? { outcome, lessonKeys: [], assessmentVersionIds: [], assessmentEvidence: [] };
    const evidence = mapping.assessmentEvidence ?? [];
    const current = evidence.find((item) => item.assessmentVersionId === assessmentVersionId) ?? { assessmentVersionId, itemKeys: [] };
    const itemKeys = current.itemKeys.includes(itemKey)
      ? current.itemKeys.filter((item) => item !== itemKey)
      : [...current.itemKeys, itemKey];
    const assessmentEvidence = [
      ...evidence.filter((item) => item.assessmentVersionId !== assessmentVersionId),
      { assessmentVersionId, itemKeys },
    ];
    saveMapping(outcome, { ...mapping, assessmentEvidence });
  };

  return <section aria-label="Liên kết kết quả học tập" className="space-y-4">
    <div>
      <h3 className="font-semibold">Nội dung và bằng chứng cho từng kết quả</h3>
      <p className="text-sm text-muted-foreground">{contentOnly
        ? 'Skill hiện đang hoàn tất theo nội dung. Nếu muốn dùng bài đánh giá đã publish, hãy chọn câu hỏi bên dưới và map vào từng kết quả; khi đó Skill sẽ yêu cầu hoàn thành bài đánh giá.'
        : 'Chọn bài học và đúng câu hỏi đánh giá để chứng minh từng kết quả.'}</p>
    </div>
    {loading ? <p role="status">Đang tải bài đánh giá...</p> : error ? <div role="alert"><p>{error}</p><Button type="button" variant="outline" onClick={() => { setLoading(true); setError(''); setRetry((current) => current + 1); }}>Thử lại</Button></div> : <>
      {assessments.length === 0 && <p role="status">Chưa có bài đánh giá đã xuất bản. Tạo bài đánh giá ở phần trên để liên kết kết quả.</p>}
      {[...new Set(outcomes)].map((outcome) => {
        const mapping = value.find((item) => item.outcome === outcome);
        const hasAssessmentEvidence = (mapping?.assessmentEvidence ?? []).some((entry) => entry.itemKeys.length > 0);
        return <fieldset key={outcome} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">{outcome}</legend>
          <div className="grid gap-4 md:grid-cols-2">
            <div><p className="text-sm font-semibold">Bài học</p>{lessons.map((lesson) => <label key={lesson.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={mapping?.lessonKeys.includes(`lesson:${lesson.id}`) ?? false} onChange={() => toggle(outcome, 'lessonKeys', `lesson:${lesson.id}`)} />{lesson.title}
            </label>)}</div>
            <div className="space-y-3"><p className="text-sm font-semibold">{contentOnly ? 'Bài đánh giá (tùy chọn)' : 'Câu hỏi đánh giá bắt buộc'}</p>{assessments.map((assessment) => {
              const selected = mapping?.assessmentVersionIds.includes(assessment.id) ?? false;
              const evidence = mapping?.assessmentEvidence?.find((item) => item.assessmentVersionId === assessment.id);
              return <div key={assessment.id} className="rounded-md border border-slate-200 p-2">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={selected} onChange={() => toggle(outcome, 'assessmentVersionIds', assessment.id)} />
                  <span>{assessment.title} · v{assessment.versionNumber} · mã {assessment.assessmentId.slice(0, 8)}</span>
                </label>
                {selected && <div className="space-y-1 pl-6">
                  {assessment.items.map((item) => <label key={item.itemKey} className="flex min-h-9 items-center gap-2 text-xs">
                    <input type="checkbox" checked={evidence?.itemKeys.includes(item.itemKey) ?? false} onChange={() => toggleAssessmentItem(outcome, assessment.id, item.itemKey)} />{item.itemKey}
                  </label>)}
                  {assessment.items.length === 0 && <p className="text-xs text-muted-foreground">Phiên bản này chưa có item để map.</p>}
                </div>}
              </div>;
            })}</div>
          </div>
          {(!mapping?.lessonKeys.length || (!contentOnly && (!mapping.assessmentVersionIds.length || !hasAssessmentEvidence))) && <p className="text-sm text-red-700">{contentOnly ? 'Chọn bài học phù hợp với mục tiêu này.' : 'Chọn bài học, phiên bản đánh giá và câu hỏi phù hợp.'}</p>}
        </fieldset>;
      })}
    </>}
  </section>;
}
