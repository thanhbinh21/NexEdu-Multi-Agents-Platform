'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Search, Trash2 } from 'lucide-react';
import { canSelectCareerEvidence, resolveCareerSkillItems, validCareerSkillLabel } from '@lms/types';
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
  UNSUPPORTED: 'Không tìm thấy chủ đề phù hợp',
  AMBIGUOUS: 'Cần xác nhận nội dung',
  NEGATED: 'Ngoài yêu cầu',
  PENDING: 'Chưa kiểm tra Catalog',
} as const;

const coverageBadgeClass = {
  EXACT: 'border-border/70 bg-muted/40 text-muted-foreground',
  PARTIAL: 'border-border/70 bg-muted/40 text-muted-foreground',
  UNSUPPORTED: 'border-warning/35 bg-warning/10 text-foreground',
  AMBIGUOUS: 'border-warning/35 bg-warning/10 text-foreground',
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
  const bulkSelection = careerBulkSelectionState(visible);

  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border/60 bg-background/80 p-3">
      <div className="min-w-0 flex-1 basis-48">
        <label htmlFor="career-review-search" className="text-xs font-medium text-muted-foreground">Tìm kỹ năng</label>
        <div className="relative mt-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input ref={searchInput} id="career-review-search" value={query} placeholder="Tìm theo tên kỹ năng…" className="h-9 rounded-lg bg-card pl-9 text-sm" onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>
      <div className="min-w-0 flex-1 basis-40 sm:grow-0">
        <label htmlFor="career-review-filter" className="text-xs font-medium text-muted-foreground">Lọc kỹ năng</label>
        <Select id="career-review-filter" value={filter} className="mt-1 h-9 w-full rounded-lg bg-card text-sm" onChange={(event) => setFilter(event.target.value)}>
          <option value="all">Tất cả</option><option value="cv">Từ CV</option><option value="jd">Từ JD</option>
          <option value="gap">Thiếu hoặc chưa rõ bằng chứng</option><option value="review">Cần xác nhận</option><option value="unsupported">Không tìm thấy chủ đề phù hợp</option>
        </Select>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg" onClick={() => setEdit({ key: null, label: '' })} disabled={busy}>Thêm kỹ năng</Button>
    </div>
    {skills.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-muted/35 px-3.5 py-2 text-xs sm:text-sm">
      <span className="font-medium text-foreground tabular-nums">
        <span className="text-primary">{skills.filter((skill) => skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry))).length}</span>
        <span className="text-muted-foreground"> / {skills.length} kỹ năng được chọn</span>
      </span>
      <div className="flex flex-wrap gap-1.5">
        <label className="flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-xs font-medium text-foreground hover:bg-muted/50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
          <Checkbox
            data-testid="career-select-all"
            aria-label="Chọn tất cả kỹ năng đang hiển thị"
            checked={bulkSelection.checked}
            indeterminate={bulkSelection.indeterminate}
            disabled={busy || bulkSelection.disabled}
            onChange={(event) => onBulkSelect(bulkSelection.eligibleSkills, event.currentTarget.checked)}
          />
          <span>Chọn tất cả kỹ năng đang hiển thị</span>
        </label>
      </div>
    </div>}
    {edit && <form className="flex flex-wrap items-end gap-2 rounded-xl border border-primary/30 bg-primary/[0.03] p-3" onSubmit={(event) => {
      event.preventDefault();
      if (!validCareerSkillLabel(edit.label.trim())) return;
      onRename(edit.key, edit.label.trim());
      setEdit(null);
      searchInput.current?.focus();
    }}>
      <div className="min-w-0 flex-1 basis-44">
        <label htmlFor="career-review-edit" className="text-xs font-medium text-foreground">{edit.key ? 'Sửa tên hoặc hợp nhất kỹ năng' : 'Tên kỹ năng mới'}</label>
        <Input id="career-review-edit" className="mt-1 h-9 rounded-lg bg-card" maxLength={100} autoFocus value={edit.label} onChange={(event) => setEdit({ ...edit, label: event.target.value })} />
        {edit.key && <p className="mt-1 text-xs text-muted-foreground">Nhập tên một kỹ năng đã có để gộp và giữ các nguồn bằng chứng.</p>}
      </div>
      <Button type="submit" size="sm" variant="secondary" className="h-9 rounded-lg" disabled={busy || !validCareerSkillLabel(edit.label.trim())}><Check aria-hidden="true" className="size-3.5" /> Xác nhận</Button>
      <Button type="button" size="sm" variant="ghost" className="h-9 rounded-lg" onClick={() => { setEdit(null); searchInput.current?.focus(); }}>Hủy</Button>
    </form>}

    {!visible.length && <div className="rounded-xl border border-dashed border-border/80 bg-background/60 px-4 py-6 text-center text-sm text-muted-foreground" role="status">
      <p>{skills.length ? 'Không có kỹ năng phù hợp bộ lọc.' : 'Chưa có kỹ năng. Hãy thêm theo tên hoặc chọn từ thư viện NexEdu.'}</p>
      {!!skills.length && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => { setQuery(''); setFilter('all'); }}>Xóa bộ lọc</Button>}
    </div>}

    {Object.entries(categoryLabels).map(([category, categoryLabel]) => {
      const members = visible.filter((skill) => skill.category === category);
      if (!members.length) return null;
      return <section key={category} aria-label={categoryLabel} className="overflow-hidden rounded-xl border border-border/60 bg-background/70">
        <h3 className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{categoryLabel}</span>
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">{members.length}</span>
        </h3>
        <ul className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2">
          {members.map((skill) => {
            const selected = skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry));
            const sources = [...new Set(skill.evidence.flatMap(({ sourceKind }) => sourceKind !== 'GOAL' ? [sourceKind] : []))];
            const needsReview = skill.confidence === 'REVIEW_REQUIRED';
            const onlyNonRequirements = skill.evidence.every((entry) => entry.negated || entry.evidenceState === 'NOT_REQUIRED' || entry.evidenceState === 'UNKNOWN');
            const coverageStatus = mappingStatuses.get(skill.skillKey) ?? 'PENDING';
            return <li key={skill.skillKey} data-testid="career-skill-row"
              className={`flex flex-col justify-between gap-2 rounded-xl border p-3 transition-colors ${selected ? 'border-primary/40 bg-primary/[0.04]' : 'border-border/60 bg-card/90 hover:border-primary/25'}`}>
              <div className="flex items-start gap-2.5">
                <Checkbox checked={selected} disabled={busy || onlyNonRequirements} className="mt-0.5 shrink-0" data-testid={`career-requirement-${skill.evidence[0]?.id}`}
                  aria-label={`${selected ? 'Bỏ chọn' : 'Chọn'} ${skill.label}`} onChange={(event) => onSelect(skill, event.currentTarget.checked)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold leading-snug break-words text-foreground">{skill.label}</span>
                    {sources.map((source) => <Badge variant="outline" key={source} className="border-border/70 bg-background/80 px-1.5 py-0 text-[10px] font-medium">{source}</Badge>)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {(coverageStatus === 'UNSUPPORTED' || coverageStatus === 'AMBIGUOUS' || coverageStatus === 'NEGATED') && (
                      <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${coverageBadgeClass[coverageStatus]}`}>
                        {mappingLabels[coverageStatus]}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">{gapLabels[skill.gap]}</span>
                    {needsReview && <span className="text-[11px] font-medium text-warning">{skill.evidence.some((entry) => entry.origin === 'AI_CANDIDATE') ? 'AI gợi ý' : 'Cần xác nhận'}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Sửa ${skill.label}`} disabled={busy} onClick={() => setEdit({ key: skill.skillKey, label: skill.label })}><Pencil aria-hidden="true" className="size-3.5" /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Xóa ${skill.label}`} disabled={busy} onClick={() => { onRemove(skill.skillKey); searchInput.current?.focus(); }}><Trash2 aria-hidden="true" className="size-3.5" /></Button>
                </div>
              </div>
              {!!sources.length && <details className="pl-6 text-xs">
                <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2">Xem nguồn ({skill.evidence.length})</summary>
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

export function careerBulkSelectionState<T extends Pick<CareerReviewedSkill, 'evidence'>>(skills: T[]) {
  const eligibleSkills = skills.filter((skill) => skill.evidence.some(canSelectCareerEvidence));
  const selectedCount = eligibleSkills.filter((skill) => skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry))).length;
  return {
    eligibleSkills,
    checked: eligibleSkills.length > 0 && selectedCount === eligibleSkills.length,
    indeterminate: selectedCount > 0 && selectedCount < eligibleSkills.length,
    disabled: eligibleSkills.length === 0,
  };
}
