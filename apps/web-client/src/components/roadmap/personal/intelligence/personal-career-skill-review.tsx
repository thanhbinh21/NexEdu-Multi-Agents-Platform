'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Search, Trash2 } from 'lucide-react';
import { resolveCareerSkillItems, validCareerSkillLabel } from '@lms/types';
import type { CareerPriority, CareerRequirement, CareerReviewedSkill, CareerSkillCategory, RoadmapDataset } from '@lms/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const categoryLabels: Record<CareerSkillCategory, string> = {
  LANGUAGE: 'Ngôn ngữ', FRAMEWORK_RUNTIME: 'Framework / Runtime', DATABASE: 'Cơ sở dữ liệu',
  CLOUD_DEVOPS: 'Cloud / DevOps', TOOLS: 'Công cụ', AI_DATA: 'AI / Dữ liệu',
  KNOWLEDGE: 'Kiến thức chuyên môn', OTHER: 'Khác',
};

const gapLabels: Record<CareerReviewedSkill['gap'], string> = {
  EVIDENCED: 'Có bằng chứng từ CV', MISSING: 'Chưa thấy bằng chứng trong CV', REVIEW: 'Cần xác nhận',
  CV_ONLY: 'Từ CV', JD_ONLY: 'Từ JD', MANUAL: 'Tự thêm',
};

const mappingLabels = {
  EXACT: 'Có nội dung học',
  PARTIAL: 'Có nội dung học',
  UNSUPPORTED: 'Chưa có nội dung',
  AMBIGUOUS: 'Cần xác nhận nội dung',
  NEGATED: 'Ngoài yêu cầu',
  PENDING: 'Chưa kiểm tra Catalog',
} as const;

const coverageBadgeClass = {
  EXACT: 'border-border/70 bg-muted/40 text-muted-foreground',
  PARTIAL: 'border-border/70 bg-muted/40 text-muted-foreground',
  UNSUPPORTED: 'border-amber-200 bg-amber-50 text-amber-900',
  AMBIGUOUS: 'border-amber-200 bg-amber-50 text-amber-800',
  NEGATED: 'border-border bg-muted text-muted-foreground',
  PENDING: 'border-border bg-muted text-muted-foreground',
} as const;

export function PersonalCareerSkillReview({ skills, dataset, busy, onSelect, onBulkSelect, onRename, onRemove, evidenceText }: {
  skills: CareerReviewedSkill[];
  dataset: RoadmapDataset | null;
  busy: boolean;
  priorities?: Record<string, CareerPriority>;
  onSelect: (skill: CareerReviewedSkill, selected: boolean) => void;
  onBulkSelect: (skills: CareerReviewedSkill[], selected: boolean) => void;
  onIntent?: (skill: CareerReviewedSkill, intent: 'LEARN' | 'REVIEW') => void;
  onPriority?: (skill: CareerReviewedSkill, priority: CareerPriority) => void;
  onRename: (skillKey: string | null, label: string) => void;
  onRemove: (skillKey: string) => void;
  evidenceText: (evidence: CareerRequirement) => string;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState<{ key: string | null; label: string } | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const mappingStatuses = useMemo(() => new Map(skills.map((skill) => {
    const relevant = skill.evidence.find((entry) => entry.sourceKind === 'JD' && entry.scope && !entry.negated);
    return [skill.skillKey, dataset ? resolveCareerSkillItems(dataset, skill.label, relevant?.scope).status : 'PENDING'] as const;
  })), [dataset, skills]);
  const needle = query.normalize('NFKC').trim().toLocaleLowerCase();
  const visible = skills.filter((skill) => {
    if (needle && ![skill.label, ...skill.evidence.map(({ sourceText }) => sourceText)].some((label) => label.toLocaleLowerCase().includes(needle))) return false;
    if (filter === 'cv' || filter === 'jd') return skill.evidence.some(({ sourceKind }) => sourceKind.toLowerCase() === filter);
    if (filter === 'gap') return skill.gap === 'MISSING' || skill.gap === 'REVIEW';
    if (filter === 'review') return skill.confidence === 'REVIEW_REQUIRED';
    if (filter === 'unsupported') return mappingStatuses.get(skill.skillKey) === 'UNSUPPORTED';
    return true;
  });

  return <div className="flex flex-col gap-5">
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1 basis-48">
        <label htmlFor="career-review-search" className="text-sm font-medium">Tìm trong kỹ năng đã nhận diện</label>
        <div className="relative mt-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input ref={searchInput} id="career-review-search" value={query} className="pl-9" onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>
      <div className="min-w-0 flex-1 basis-40 sm:grow-0">
        <label htmlFor="career-review-filter" className="text-sm font-medium">Lọc kỹ năng</label>
        <Select id="career-review-filter" value={filter} className="mt-1 w-full" onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Tất cả</option><option value="cv">Từ CV</option><option value="jd">Từ JD</option>
          <option value="gap">Thiếu hoặc chưa rõ bằng chứng</option><option value="review">Cần xác nhận</option><option value="unsupported">Chưa có nội dung</option>
        </Select>
      </div>
      <Button type="button" variant="outline" onClick={() => setEdit({ key: null, label: '' })} disabled={busy}>Thêm kỹ năng</Button>
    </div>
    {skills.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 px-3 py-2 text-sm">
      <span>{skills.filter((skill) => skill.evidence.some(({ confirmed }) => confirmed)).length} / {skills.length} kỹ năng được chọn</span>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" data-testid="career-select-all" onClick={() => onBulkSelect(visible, true)} disabled={!visible.length || busy}>Chọn tất cả</Button>
        <Button type="button" variant="ghost" size="sm" data-testid="career-clear-all" onClick={() => onBulkSelect(visible, false)} disabled={!visible.some((skill) => skill.evidence.some(({ confirmed }) => confirmed)) || busy}>Bỏ chọn tất cả</Button>
      </div>
    </div>}
    {edit && <form className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-background p-3" onSubmit={(event) => {
      event.preventDefault();
      if (!validCareerSkillLabel(edit.label.trim())) return;
      onRename(edit.key, edit.label.trim());
      setEdit(null);
      searchInput.current?.focus();
    }}>
      <div className="min-w-0 flex-1 basis-44">
        <label htmlFor="career-review-edit" className="text-sm font-medium">{edit.key ? 'Sửa tên hoặc hợp nhất kỹ năng' : 'Tên kỹ năng mới'}</label>
        <Input id="career-review-edit" className="mt-1" maxLength={100} autoFocus value={edit.label} onChange={(event) => setEdit({ ...edit, label: event.target.value })} />
        {edit.key && <p className="mt-1 text-xs text-muted-foreground">Nhập tên một kỹ năng đã có để gộp và giữ các nguồn bằng chứng.</p>}
      </div>
      <Button type="submit" variant="secondary" disabled={busy || !validCareerSkillLabel(edit.label.trim())}><Check aria-hidden="true" /> Xác nhận</Button>
      <Button type="button" variant="ghost" onClick={() => { setEdit(null); searchInput.current?.focus(); }}>Hủy</Button>
    </form>}

    {!visible.length && <div className="rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground" role="status">
      {skills.length ? 'Không có kỹ năng phù hợp bộ lọc.' : 'Chưa có kỹ năng. Bạn có thể thêm bằng tên hoặc tìm trong Catalog.'}
      {!!skills.length && <Button type="button" variant="ghost" size="sm" onClick={() => { setQuery(''); setFilter('all'); }}>Xóa bộ lọc</Button>}
    </div>}

    {Object.entries(categoryLabels).map(([category, categoryLabel]) => {
      const members = visible.filter((skill) => skill.category === category);
      if (!members.length) return null;
      return <section key={category} aria-label={categoryLabel} className="overflow-hidden rounded-xl border border-border bg-background/85">
        <h3 className="border-b border-border bg-muted/35 px-4 py-2 text-sm font-semibold">{categoryLabel} <span className="font-normal text-muted-foreground">· {members.length}</span></h3>
        <ul className="grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((skill) => {
            const selected = skill.evidence.some((entry) => entry.confirmed && !entry.negated);
            const sources = [...new Set(skill.evidence.flatMap(({ sourceKind }) => sourceKind !== 'GOAL' ? [sourceKind] : []))];
            const needsReview = skill.confidence === 'REVIEW_REQUIRED';
            const onlyNonRequirements = skill.evidence.every((entry) => entry.negated || entry.evidenceState === 'NOT_REQUIRED' || entry.evidenceState === 'UNKNOWN');
            const coverageStatus = mappingStatuses.get(skill.skillKey) ?? 'PENDING';
            return <li key={skill.skillKey} data-testid="career-skill-row"
              className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition-colors ${selected ? 'border-primary/50 bg-primary/[0.03]' : 'border-border/80 bg-card/80'}`}>
              <div className="flex items-start gap-2.5">
                <Checkbox checked={selected} disabled={busy || onlyNonRequirements} className="mt-0.5 shrink-0" data-testid={`career-requirement-${skill.evidence[0]?.id}`}
                  aria-label={`${selected ? 'Bỏ chọn' : 'Chọn'} ${skill.label}`} onChange={(event) => onSelect(skill, event.currentTarget.checked)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold leading-snug break-words text-foreground">{skill.label}</span>
                    {sources.map((source) => <Badge variant="outline" key={source} className="px-1.5 py-0 text-[10px]">{source}</Badge>)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {(coverageStatus === 'UNSUPPORTED' || coverageStatus === 'AMBIGUOUS' || coverageStatus === 'NEGATED') && (
                      <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${coverageBadgeClass[coverageStatus]}`}>
                        {mappingLabels[coverageStatus]}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">{gapLabels[skill.gap]}</span>
                    {needsReview && <span className="text-[11px] font-medium text-amber-700">{skill.evidence.some((entry) => entry.origin === 'AI_CANDIDATE') ? 'AI gợi ý' : 'Cần xác nhận'}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Sửa ${skill.label}`} disabled={busy} onClick={() => setEdit({ key: skill.skillKey, label: skill.label })}><Pencil aria-hidden="true" className="size-3.5" /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Xóa ${skill.label}`} disabled={busy} onClick={() => { onRemove(skill.skillKey); searchInput.current?.focus(); }}><Trash2 aria-hidden="true" className="size-3.5" /></Button>
                </div>
              </div>
              {!!sources.length && <details className="pl-6 text-xs">
                <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2">Xem bằng chứng ({skill.evidence.length})</summary>
                <ul className="mt-1.5 flex flex-col gap-1 text-muted-foreground">
                  {skill.evidence.map((entry) => <li key={entry.id} className="break-words text-[11px]">
                    {entry.sourceKind === 'GOAL' ? 'Bạn bổ sung' : `${entry.sourceKind}${entry.priority === 'MUST' && entry.sourceKind === 'JD' ? ' · Bắt buộc' : entry.priority === 'NICE' && entry.sourceKind === 'JD' ? ' · Ưu tiên' : ''}`} — {evidenceText(entry)}
                  </li>)}
                </ul>
              </details>}
            </li>;
          })}
        </ul>
      </section>;
    })}
  </div>;
}
