'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { CreatorContentPracticeSchema, type CreatorContentPractice } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CreatorPracticeTextField } from '@/components/instructor/course-authoring/creator-practice-text-field';
import { practiceMatchesSnapshot } from '@/components/instructor/course-authoring/creator-content-editor-state';

export interface CreatorContentPracticeErrors {
  title?: string;
  prompt?: string;
  successCriteria?: string;
  hint?: string;
  solution?: string;
  form?: string;
}

export function validateCreatorContentPractice(practice: CreatorContentPractice): CreatorContentPracticeErrors {
  const result = CreatorContentPracticeSchema.safeParse(practice);
  if (result.success) return {};

  const errors: CreatorContentPracticeErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field === 'title' || field === 'prompt' || field === 'hint' || field === 'solution' || field === 'successCriteria') {
      errors[field] ??= field === 'successCriteria'
        ? 'Nhập ít nhất một tiêu chí hợp lệ; mỗi tiêu chí cần từ 3 đến 1.000 ký tự.'
        : field === 'title'
          ? 'Tên bài thực hành cần từ 3 đến 200 ký tự.'
          : field === 'prompt'
            ? 'Đề bài cần từ 5 đến 10.000 ký tự.'
            : field === 'hint'
              ? 'Gợi ý không được vượt quá 10.000 ký tự.'
              : 'Lời giải không được vượt quá 20.000 ký tự.';
    } else {
      errors.form ??= 'Không thể lưu bài thực hành này. Hãy kiểm tra lại thông tin.';
    }
  }
  return errors;
}

export function reindexCreatorContentPractices(practices: CreatorContentPractice[]): CreatorContentPractice[] {
  return practices.map((practice, order) => ({ ...practice, order }));
}

export function splitPracticeCriteria(value: string): string[] {
  return value.split('\n');
}

export function creatorPracticeMatchesSnapshot(
  practice: CreatorContentPractice,
  snapshot: CreatorContentPractice,
): boolean {
  return practiceMatchesSnapshot(practice, snapshot);
}

interface CreatorContentPracticesProps {
  practices: CreatorContentPractice[];
  savedPractices: CreatorContentPractice[];
  onChange: (practices: CreatorContentPractice[]) => void;
  onSave: (practiceKey: string) => Promise<boolean>;
  disabled?: boolean;
  savingKey?: string;
  hideHeading?: boolean;
}

export function CreatorContentPractices({
  practices,
  savedPractices,
  onChange,
  onSave,
  disabled = false,
  savingKey,
  hideHeading = false,
}: CreatorContentPracticesProps) {
  const [expandedKeys, setExpandedKeys] = useState<string[]>(() => practices
    .filter(practice => !savedPractices.some(saved => creatorPracticeMatchesSnapshot(practice, saved)))
    .map(practice => practice.key));
  const [errorsByKey, setErrorsByKey] = useState<Record<string, CreatorContentPracticeErrors>>({});

  const updatePractice = (key: string, patch: Partial<CreatorContentPractice>) => {
    const next = practices.map(practice => practice.key === key ? { ...practice, ...patch } : practice);
    onChange(reindexCreatorContentPractices(next));
    setErrorsByKey(current => ({ ...current, [key]: {} }));
  };

  const addPractice = () => {
    const practice: CreatorContentPractice = {
      key: `practice-${crypto.randomUUID()}`,
      title: '',
      prompt: '',
      successCriteria: [],
      starterMaterials: [],
      hint: '',
      solution: '',
      order: practices.length,
    };
    onChange(reindexCreatorContentPractices([...practices, practice]));
    setExpandedKeys(current => [...current, practice.key]);
  };

  const deletePractice = (key: string) => {
    onChange(reindexCreatorContentPractices(practices.filter(practice => practice.key !== key)));
    setExpandedKeys(current => current.filter(value => value !== key));
    setErrorsByKey(current => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const savePractice = async (practice: CreatorContentPractice) => {
    setExpandedKeys(current => current.includes(practice.key) ? current : [...current, practice.key]);
    const errors = validateCreatorContentPractice(practice);
    setErrorsByKey(current => ({ ...current, [practice.key]: errors }));
    if (Object.keys(errors).length > 0 || disabled || savingKey) return;

    try {
      if (!await onSave(practice.key)) {
        setErrorsByKey(current => ({ ...current, [practice.key]: { form: 'Chưa lưu được bài thực hành. Dữ liệu vẫn được giữ để bạn thử lại.' } }));
        return;
      }
      setExpandedKeys(current => current.filter(key => key !== practice.key));
      setErrorsByKey(current => ({ ...current, [practice.key]: {} }));
    } catch {
      setErrorsByKey(current => ({ ...current, [practice.key]: { form: 'Chưa lưu được bài thực hành. Dữ liệu vẫn được giữ để bạn thử lại.' } }));
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby={hideHeading ? undefined : 'creator-practices-title'} aria-label={hideHeading ? 'Danh sách bài thực hành' : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {!hideHeading && <h2 id="creator-practices-title" className="text-base font-bold text-foreground">Bài thực hành</h2>}
          <p className="mt-1 text-sm text-muted-foreground">Người học có thể nộp bài để nhận phản hồi từ Creator.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addPractice} disabled={disabled || practices.length >= 50}>
          <Plus aria-hidden="true" /> Thêm bài thực hành
        </Button>
      </div>

      {practices.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-4 text-sm text-muted-foreground">
          Chưa có bài thực hành. Bạn có thể thêm bài để người học luyện tập.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {practices.map((practice, index) => {
            const persisted = savedPractices.some(saved => creatorPracticeMatchesSnapshot(practice, saved));
            return (
              <PracticeCard
                key={practice.key}
                practice={practice}
                index={index}
                expanded={expandedKeys.includes(practice.key)}
                persisted={persisted}
                errors={errorsByKey[practice.key] ?? {}}
                saving={savingKey === practice.key}
                disabled={disabled || Boolean(savingKey)}
                onToggle={() => setExpandedKeys(current => current.includes(practice.key)
                  ? current.filter(key => key !== practice.key)
                  : [...current, practice.key])}
                onChange={patch => updatePractice(practice.key, patch)}
                onDelete={() => deletePractice(practice.key)}
                onSave={() => void savePractice(practice)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function PracticeCard({
  practice,
  index,
  expanded,
  persisted,
  errors,
  saving,
  disabled,
  onToggle,
  onChange,
  onDelete,
  onSave,
}: {
  practice: CreatorContentPractice;
  index: number;
  expanded: boolean;
  persisted: boolean;
  errors: CreatorContentPracticeErrors;
  saving: boolean;
  disabled: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<CreatorContentPractice>) => void;
  onDelete: () => void;
  onSave: () => void;
}) {
  const id = useId();
  const panelId = `${id}-panel`;
  const criteriaValue = practice.successCriteria.join('\n');
  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white/90">
      <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
        <h3 className="min-w-0 flex-1">
          <button type="button" className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={expanded} aria-controls={panelId} onClick={onToggle}>
            {expanded ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            <span className="truncate">Bài thực hành {index + 1}</span>
            {persisted ? (
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-success" role="status">
                <Check aria-hidden="true" /> Đã lưu
              </span>
            ) : <span className="ml-auto shrink-0 text-xs font-medium text-muted-foreground">Chưa lưu</span>}
          </button>
        </h3>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Xóa bài thực hành ${index + 1}`} disabled={disabled} onClick={onDelete}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      {expanded && (
        <div id={panelId} className="flex flex-col gap-4 border-t border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-title`} className="text-sm font-semibold">Tên bài thực hành <span className="text-destructive">*</span></label>
            <Input
              id={`${id}-title`}
              value={practice.title}
              maxLength={200}
              required
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? `${id}-title-error` : undefined}
              disabled={disabled}
              onChange={event => onChange({ title: event.target.value })}
              placeholder="Ví dụ: Xây dựng endpoint có retry an toàn"
            />
            {errors.title && <p id={`${id}-title-error`} className="text-sm text-destructive" role="alert">{errors.title}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-prompt`} className="text-sm font-semibold">Đề bài <span className="text-destructive">*</span></label>
            <textarea
              id={`${id}-prompt`}
              value={practice.prompt}
              maxLength={10_000}
              required
              aria-invalid={Boolean(errors.prompt)}
              aria-describedby={errors.prompt ? `${id}-prompt-error` : undefined}
              disabled={disabled}
              onChange={event => onChange({ prompt: event.target.value })}
              placeholder="Mô tả rõ nhiệm vụ người học cần hoàn thành."
              className="min-h-28 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {errors.prompt && <p id={`${id}-prompt-error`} className="text-sm text-destructive" role="alert">{errors.prompt}</p>}
          </div>

          <div>
            <CreatorPracticeTextField
              label="Tiêu chí hoàn thành *"
              value={criteriaValue}
              onChange={value => onChange({ successCriteria: splitPracticeCriteria(value) })}
              placeholder="Mỗi dòng là một tiêu chí"
              description="Nhập ít nhất một tiêu chí, mỗi dòng một tiêu chí."
              maxLength={12_011}
              required
              error={errors.successCriteria}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <CreatorPracticeTextField
                label="Gợi ý (không bắt buộc)"
                value={practice.hint ?? ''}
                onChange={value => onChange({ hint: value })}
                placeholder="Gợi ý để người học có thể tự tiếp tục"
                maxLength={10_000}
                error={errors.hint}
              />
            </div>
            <div>
              <CreatorPracticeTextField
                label="Lời giải tham khảo (không bắt buộc)"
                value={practice.solution ?? ''}
                onChange={value => onChange({ solution: value })}
                placeholder="Lời giải chỉ hiển thị theo quyền của người học"
                maxLength={20_000}
                error={errors.solution}
              />
            </div>
          </div>

          {errors.form && <p className="text-sm text-destructive" role="alert">{errors.form}</p>}
          <div className="flex justify-end">
            <Button type="button" onClick={onSave} disabled={disabled} loading={saving}>
              <Check aria-hidden="true" /> Lưu bài thực hành
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
