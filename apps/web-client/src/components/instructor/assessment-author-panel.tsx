'use client';

import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { createAssessmentAction, publishAssessmentAction, type AssessmentItemInput } from '@/app/actions/assessment';
import { Button } from '@/components/ui/button';

const emptyItem = (index: number): AssessmentItemInput => ({
  itemKey: `Q${index + 1}`,
  prompt: '',
  choices: ['A', 'B', 'C', 'D'].map((key) => ({ key, text: '' })),
  correctKey: 'A',
  rationale: '',
  points: 1,
});

export function AssessmentAuthorPanel({
  courseId,
  onPublished,
}: {
  courseId: string;
  onPublished: (assessmentVersionId: string) => void;
}) {
  const [title, setTitle] = useState('Bài đánh giá cuối khóa');
  const [items, setItems] = useState<AssessmentItemInput[]>([emptyItem(0)]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const updateItem = (index: number, update: Partial<AssessmentItemInput>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...update } : item));
  };

  const publish = async () => {
    setBusy(true);
    const created = await createAssessmentAction({
      courseId, title, passScore: 80, attemptLimit: 3, retryDelaySec: 0,
      feedbackPolicy: 'ON_SUBMIT', items,
    });
    if (!created.success || !created.data) {
      setBusy(false);
      setMessage(created.message);
      return;
    }
    const published = await publishAssessmentAction(created.data.id);
    setBusy(false);
    setMessage(published.message);
    if (published.success && published.data) onPublished(published.data.id);
  };

  const valid = title.trim() && items.every((item) => item.prompt.trim()
    && item.choices.every((choice) => choice.text.trim())
    && item.choices.some((choice) => choice.key === item.correctKey));

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4" aria-label="Assessment authoring">
      <div>
        <p className="font-semibold">Bài đánh giá bắt buộc (tùy chọn)</p>
        <p className="text-xs text-muted-foreground">AssessmentVersion được publish trước và bind vào CourseVersion khi xuất bản khóa học.</p>
      </div>
      <label className="block text-sm font-semibold">Tên bài đánh giá
        <input className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 font-normal" value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      {items.map((item, index) => (
        <fieldset key={item.itemKey} className="space-y-3 rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">Câu {index + 1}</legend>
          <textarea className="min-h-16 w-full rounded-lg border border-slate-200 p-2 text-sm" aria-label={`Nội dung câu ${index + 1}`} value={item.prompt} onChange={(event) => updateItem(index, { prompt: event.target.value })} />
          <div className="grid gap-2 md:grid-cols-2">
            {item.choices.map((choice, choiceIndex) => (
              <label key={choice.key} className="flex items-center gap-2 text-sm">
                <input type="radio" name={`correct-${item.itemKey}`} checked={item.correctKey === choice.key} onChange={() => updateItem(index, { correctKey: choice.key })} aria-label={`${choice.key} là đáp án đúng`} />
                <span className="font-semibold">{choice.key}</span>
                <input className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-2" value={choice.text} onChange={(event) => {
                  const choices = [...item.choices];
                  choices[choiceIndex] = { ...choice, text: event.target.value };
                  updateItem(index, { choices });
                }} />
              </label>
            ))}
          </div>
          {items.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="mr-1 size-3.5" /> Xóa câu</Button>}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, emptyItem(current.length)])}><Plus className="mr-1 size-4" /> Thêm câu</Button>
        <Button type="button" onClick={() => void publish()} disabled={busy || !valid}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Publish assessment</Button>
      </div>
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
