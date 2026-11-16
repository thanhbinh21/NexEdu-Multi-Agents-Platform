'use client';
import { useState } from 'react';
import type { CompanionPracticeView } from '@lms/types';
import { Button } from '@/components/ui/button';

export function CompanionPracticeCard({practice, busy, interactive, onReveal}: {practice: CompanionPracticeView; busy: boolean; interactive: boolean;
  onReveal: (questionId: string, stage: 'HINT' | 'EXPLANATION') => void}) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  return <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4" aria-label={practice.label}>
    <p className="text-sm font-semibold">{practice.label}</p>
    <p className="text-xs text-muted-foreground">Minh họa soạn sẵn trong development. Không chấm điểm hoặc cập nhật tiến độ.</p>
    <p className="text-xs text-muted-foreground">Bộ minh họa gồm {practice.actualCount} câu; bạn đã chọn {practice.requestedCount} câu.</p>
    {practice.questions.map((question, index) => <fieldset key={question.id} className="flex min-w-0 flex-col gap-3 border-t border-border pt-3">
      <legend className="text-sm font-medium">{index + 1}. {question.prompt}</legend>
      {question.options?.map(option => <label key={option.id} className="flex items-start gap-2 text-sm">
        {interactive && <input type="radio" name={question.id} value={option.id} checked={choices[question.id] === option.id}
          onChange={() => setChoices(previous => ({...previous, [question.id]: option.id}))} />}{option.text}
      </label>)}
      {!question.options && interactive && <label className="text-sm">Câu trả lời của bạn (không lưu)<textarea className="mt-2 w-full rounded-lg border border-input bg-background p-2"
        value={choices[question.id] ?? ''} onChange={event => setChoices(previous => ({...previous, [question.id]: event.target.value}))} maxLength={1000} /></label>}
      {question.hint && <p className="text-sm">Gợi ý: {question.hint}</p>}
      {question.answer && <p className="text-sm">Đáp án: {question.options?.find(option => option.id === question.answer)?.text ?? question.answer}</p>}
      {question.explanation && <p className="whitespace-pre-wrap text-sm">{question.explanation}</p>}
      {interactive && <div className="flex flex-wrap gap-2">
        {question.revealedStage === 'QUESTION' && <Button size="sm" variant="outline" disabled={busy} onClick={() => onReveal(question.id, 'HINT')}>Gợi ý</Button>}
        {question.revealedStage !== 'EXPLANATION' && <Button size="sm" variant="outline" disabled={busy} onClick={() => onReveal(question.id, 'EXPLANATION')}>Xem đáp án và giải thích</Button>}
      </div>}
    </fieldset>)}
  </section>;
}
