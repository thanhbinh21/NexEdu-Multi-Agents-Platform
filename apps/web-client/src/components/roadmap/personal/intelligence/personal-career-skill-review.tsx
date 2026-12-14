'use client';

import { memo, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Info, Pencil, Search, Trash2 } from 'lucide-react';
import { canSelectCareerEvidence, careerSkillIdentity, resolveCareerSkillItems, validCareerSkillLabel } from '@lms/types';
import type { CareerEvidenceAnalysis, CareerPriority, CareerRequirement, CareerReviewedSkill, CareerSkillCategory, RoadmapDataset, RoadmapItem } from '@lms/types';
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

const contextLabels = {
  NO_EXPERIENCE: 'Chưa có kinh nghiệm', LIMITED: 'Đã tiếp xúc, chưa thành thạo',
  LISTED: 'Chỉ liệt kê', LEARNING: 'Đang học', IMPLEMENTED: 'Đã triển khai', OPERATED: 'Đã vận hành',
  WANTS_TO_LEARN: 'Muốn học', PRIMARY_DUTY: 'Nhiệm vụ chính', MUST: 'Bắt buộc', NICE: 'Điểm cộng',
  ALTERNATIVE: 'Có thể thay thế', UNCLEAR: 'Chưa rõ',
};
const adviceLabels = {
  CONFIRM: 'Kiểm tra lại', ASK_LEARNER: 'Bạn tự đánh giá thêm', LEARN_FIRST: 'Nên học trước',
  REVIEW_IF_WANTED: 'Có thể ôn lại', LOWER_PRIORITY: 'Có thể học sau', ABSTAIN: '',
};

const mappingLabels = {
  EXACT: 'Có trong Catalog',
  PARTIAL: 'Khớp một phần Catalog',
  UNSUPPORTED: 'Chưa có trong Catalog',
  AMBIGUOUS: 'Cần xác nhận nội dung',
  NEGATED: 'Ngoài yêu cầu',
  PENDING: 'Chưa kiểm tra Catalog',
} as const;

const coverageBadgeClass = {
  EXACT: 'border-emerald-300/80 bg-emerald-50/80 text-emerald-800',
  PARTIAL: 'border-primary/30 bg-primary/10 text-primary',
  UNSUPPORTED: 'border-amber-300/80 bg-amber-50/90 text-amber-900',
  AMBIGUOUS: 'border-amber-300/80 bg-amber-50/90 text-amber-900',
  NEGATED: 'border-border bg-muted text-muted-foreground',
  PENDING: 'border-border bg-muted text-muted-foreground',
} as const;

function TopicChoices({ dataset, itemsById, skill, preference, onChange, busy }: {
  dataset: RoadmapDataset; itemsById: Map<string, RoadmapItem>; skill: CareerReviewedSkill; preference?: string[];
  onChange: (ids?: string[]) => void; busy: boolean;
}) {
  const topics = useMemo(() => {
    const defaults = resolveCareerSkillItems(dataset, skill.label).itemIds;
    const allowed = resolveCareerSkillItems(dataset, skill.label, undefined, true).itemIds;
    return { defaults, choices: allowed.flatMap(id => itemsById.get(id) ?? []) };
  }, [dataset, itemsById, skill.label]);
  if (topics.choices.length < 2) return null;
  const selected = preference ?? topics.defaults;
  return <details className="pl-6 text-xs">
    <summary className="cursor-pointer font-medium text-primary">Chọn chủ đề ({selected.length}/{topics.choices.length})</summary>
    <p className="my-2 text-muted-foreground">Chọn riêng từ 1 đến 20 mục. Các mục liên quan có thể chỉ khớp một phần.</p>
    {selected.length > 20 && <p className="text-muted-foreground">Đang dùng toàn bộ mặc định. Chọn một mục để bắt đầu danh sách riêng.</p>}
    {topics.choices.map(item => {
      if (selected.length > 20) return <button key={item.id} type="button" disabled={busy}
        className="block py-1.5 text-left text-primary underline" onClick={() => onChange([item.id])}>{item.title}</button>;
      const checked = selected.includes(item.id);
      return <label key={item.id} className="flex items-start gap-2 py-1.5">
        <Checkbox checked={checked} disabled={busy || (checked ? selected.length === 1 : selected.length >= 20)}
          onChange={() => onChange(checked ? selected.filter(id => id !== item.id) : [...selected, item.id])} />
        <span>{item.title}{topics.defaults.includes(item.id) && ' · Mặc định'}</span>
      </label>;
    })}
    {preference && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onChange()}>Về mặc định</Button>}
  </details>;
}

const CareerSkillRow = memo(function CareerSkillRow({
  skill,
  peers,
  coverageStatus,
  dataset,
  itemsById,
  busy,
  hasCatalogRef,
  skillAnalysis,
  skillExperience,
  priorityOverride,
  preference,
  onSelect,
  onIntent,
  onPriority,
  onExperience,
  onItems,
  onStartEdit,
  onRemove,
  onAddPersonalGoal,
  evidenceText,
}: {
  skill: CareerReviewedSkill;
  peers: string[];
  coverageStatus: keyof typeof mappingLabels;
  dataset: RoadmapDataset | null;
  itemsById: Map<string, RoadmapItem>;
  busy: boolean;
  hasCatalogRef: boolean;
  skillAnalysis: CareerEvidenceAnalysis[];
  skillExperience: string;
  priorityOverride?: CareerPriority;
  preference?: string[];
  onSelect: (skill: CareerReviewedSkill, selected: boolean) => void;
  onIntent?: (skill: CareerReviewedSkill, intent: 'LEARN' | 'REVIEW') => void;
  onPriority?: (skill: CareerReviewedSkill, priority: CareerPriority | 'AUTO') => void;
  onExperience?: (skill: CareerReviewedSkill, value: string) => void;
  onItems?: (key: string, ids?: string[]) => void;
  onStartEdit: (skillKey: string, label: string) => void;
  onRemove: (skillKey: string) => void;
  onAddPersonalGoal: (label: string) => void;
  evidenceText: (evidence: CareerRequirement) => string;
}) {
  const selected = skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry));
  const sources = [...new Set(skill.evidence.flatMap(({ sourceKind }) => sourceKind !== 'GOAL' ? [sourceKind] : []))];
  const needsReview = skill.confidence === 'REVIEW_REQUIRED';
  const alternatives = new Set(skill.evidence.flatMap(entry => entry.alternativeGroup ? [entry.alternativeGroup] : []));
  const onlyNonRequirements = skill.evidence.every((entry) => entry.negated || entry.evidenceState === 'NOT_REQUIRED' || entry.evidenceState === 'UNKNOWN');

  return <li data-testid="career-skill-row"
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
          <span className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${coverageBadgeClass[coverageStatus]}`}>
            {mappingLabels[coverageStatus]}
          </span>
          {!selected && skill.evidence.some(entry => entry.ambiguityReason && canSelectCareerEvidence(entry)) &&
            <span className="text-xs">Chọn riêng để xác nhận</span>}
          {alternatives.size > 0 && <span className="text-xs">Có lựa chọn thay thế · Chỉ cần một trong nhóm
            {peers.length > 0 && ` (${[skill.label, ...peers].join(' hoặc ')})`}</span>}
          <span className="text-[11px] text-muted-foreground">{gapLabels[skill.gap]}</span>
          {needsReview && <span className="text-[11px] font-medium text-warning">{skill.evidence.some((entry) => entry.origin === 'AI_CANDIDATE') ? 'AI gợi ý' : 'Cần xác nhận'}</span>}
        </div>
        {coverageStatus === 'UNSUPPORTED' && (
          <p className="mt-1.5 text-[11px] text-amber-800">
            Chưa được NexEdu hỗ trợ — cần tự học hoặc bổ sung từ nguồn khác.
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-0.5">
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Sửa ${skill.label}`} disabled={busy} onClick={() => onStartEdit(skill.skillKey, skill.label)}><Pencil aria-hidden="true" className="size-3.5" /></Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Xóa ${skill.label}`} disabled={busy} onClick={() => onRemove(skill.skillKey)}><Trash2 aria-hidden="true" className="size-3.5" /></Button>
      </div>
    </div>
    {onlyNonRequirements && skill.evidence.some(e => e.sourceKind === 'CV' && e.evidenceState === 'UNKNOWN') &&
      <Button type="button" size="sm" variant="outline" className="self-start" disabled={busy}
        onClick={() => onAddPersonalGoal(skill.label)}>Thêm làm mục tiêu cá nhân</Button>}
    {skillAnalysis.map(row => {
      const source = skill.evidence.find(e => e.id === row.requirementId && e.start === row.start && e.end === row.end);
      if (!source) return null;
      if (source.sourceKind === 'CV' && skillExperience) return null;
      const advice = adviceLabels[row.recommendation];
      return <div key={row.requirementId} className="pl-6 text-xs text-muted-foreground">
        AI · {source.sourceKind} · {contextLabels[row.context]}{advice && ` · ${advice}`}
        {coverageStatus === 'UNSUPPORTED' && row.suggestedTopic &&
          <p className="mt-1">AI đề xuất ngoài danh mục (chưa kiểm duyệt) · {row.suggestedTopic}</p>}
      </div>;
    })}
    {selected && sources.includes('CV') && onIntent && <label className="pl-6 text-xs">
      Kinh nghiệm của bạn với {skill.label}
      <Select disabled={busy} value={skillExperience}
        onChange={event => onExperience?.(skill, event.target.value)}>
        <option value="">Theo nguồn</option><option value="USED">Đã dùng · Gợi ý ôn</option>
        <option value="LIMITED">Đã dùng, chưa vững</option><option value="NONE">Chưa có kinh nghiệm</option>
        <option value="WANT">Muốn học</option>
      </Select>
    </label>}
    {selected && <div className="flex flex-wrap gap-2 pl-6 text-xs">
      {onIntent && <label className="min-w-32 flex-1">Mục tiêu với {skill.label}
        <Select disabled={busy} value={skill.evidence.some(e => e.confirmed && e.intent === 'REVIEW') ? 'REVIEW' : 'LEARN'}
          onChange={event => onIntent(skill, event.target.value === 'REVIEW' ? 'REVIEW' : 'LEARN')}>
          <option value="LEARN">Học</option><option value="REVIEW">Ôn tập</option>
        </Select>
      </label>}
      {onPriority && <label className="min-w-36 flex-1">Ưu tiên học {skill.label}
        <Select disabled={busy} value={priorityOverride ?? 'AUTO'}
          onChange={event => onPriority(skill, event.target.value as CareerPriority | 'AUTO')}>
          <option value="AUTO">Theo nguồn</option><option value="MUST">Học trước</option>
          <option value="UNSPECIFIED">Bình thường</option><option value="NICE">Học sau</option>
        </Select>
      </label>}
    </div>}
    {selected && dataset && onItems && !hasCatalogRef && !skill.evidence.some(e => e.sourceKind === 'JD' && e.scope) &&
      <TopicChoices dataset={dataset} itemsById={itemsById} skill={skill} busy={busy} preference={preference}
        onChange={ids => onItems(skill.skillKey, ids)} />}
    {!!sources.length && <details className="pl-6 text-xs">
      <summary className="w-fit cursor-pointer rounded-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-2">Xem nguồn ({skill.evidence.length})</summary>
      <ul className="mt-1.5 flex flex-col gap-1 text-muted-foreground">
        {skill.evidence.map((entry) => <li key={entry.id} className="break-words text-[11px]">
          {entry.sourceKind === 'GOAL' ? 'Bạn bổ sung' : `${entry.sourceKind}${entry.priority === 'MUST' && entry.sourceKind === 'JD' ? ' · Bắt buộc' : entry.priority === 'NICE' && entry.sourceKind === 'JD' ? ' · Ưu tiên' : ''}`} — {evidenceText(entry)}
        </li>)}
      </ul>
    </details>}
  </li>;
});

export function PersonalCareerSkillReview({ skills, dataset, busy, onSelect, onBulkSelect, onRename, onRemove, evidenceText,
  onIntent, onPriority, priorities, preferences, onItems, catalogRefs, analysis, experience, onExperience }: {
  experience?: Record<string, string>;
  onExperience?: (skill: CareerReviewedSkill, value: string) => void;
  analysis?: CareerEvidenceAnalysis[];
  skills: CareerReviewedSkill[];
  dataset: RoadmapDataset | null;
  busy: boolean;
  priorities?: Record<string, CareerPriority>;
  preferences?: Record<string, string[]>;
  catalogRefs?: Record<string, unknown>;
  onItems?: (key: string, ids?: string[]) => void;
  onSelect: (skill: CareerReviewedSkill, selected: boolean) => void;
  onBulkSelect: (skills: CareerReviewedSkill[], selected: boolean) => void;
  onIntent?: (skill: CareerReviewedSkill, intent: 'LEARN' | 'REVIEW') => void;
  onPriority?: (skill: CareerReviewedSkill, priority: CareerPriority | 'AUTO') => void;
  onRename: (skillKey: string | null, label: string) => void;
  onRemove: (skillKey: string) => void;
  evidenceText: (evidence: CareerRequirement) => string;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState<{ key: string | null; label: string } | null>(null);
  const [manualFeedback, setManualFeedback] = useState<{ status: 'added' | 'duplicate'; text: string } | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const itemsById = useMemo(() => new Map((dataset?.items ?? []).map((item) => [item.id, item])), [dataset]);
  const mappingStatuses = useMemo(() => new Map(skills.map((skill) => {
    const scopes = skill.evidence.filter(entry => entry.sourceKind === 'JD' && entry.scope && canSelectCareerEvidence(entry));
    const status = dataset && scopes.length <= 1 ? resolveCareerSkillItems(dataset, skill.label, scopes[0]?.scope).status : 'PENDING';
    return [skill.skillKey, status] as const;
  })), [dataset, skills]);
  const peersBySkillKey = useMemo(() => {
    const byGroup = new Map<string, string[]>();
    for (const skill of skills) {
      for (const entry of skill.evidence) {
        if (!entry.alternativeGroup) continue;
        const list = byGroup.get(entry.alternativeGroup) ?? [];
        if (!list.includes(skill.label)) list.push(skill.label);
        byGroup.set(entry.alternativeGroup, list);
      }
    }
    return new Map(skills.map((skill) => {
      const groups = new Set(skill.evidence.flatMap((entry) => entry.alternativeGroup ? [entry.alternativeGroup] : []));
      const peers = groups.size ? [...new Set([...groups].flatMap((g) => byGroup.get(g) ?? []))].filter((label) => label !== skill.label) : [];
      return [skill.skillKey, peers] as const;
    }));
  }, [skills]);
  const analysisByReqId = useMemo(() => {
    const map = new Map<string, CareerEvidenceAnalysis>();
    for (const row of analysis ?? []) map.set(row.requirementId, row);
    return map;
  }, [analysis]);
  const needle = query.normalize('NFKC').trim().toLocaleLowerCase();
  const visible = useMemo(() => skills.filter((skill) => {
    if (needle && ![skill.label, ...skill.evidence.map(({ sourceText }) => sourceText)].some((label) => label.toLocaleLowerCase().includes(needle))) return false;
    if (filter === 'supported') {
      const st = mappingStatuses.get(skill.skillKey);
      return st === 'EXACT' || st === 'PARTIAL';
    }
    if (filter === 'cv' || filter === 'jd') return skill.evidence.some(({ sourceKind }) => sourceKind.toLowerCase() === filter);
    if (filter === 'gap') return skill.gap === 'MISSING' || skill.gap === 'REVIEW';
    if (filter === 'review') return skill.confidence === 'REVIEW_REQUIRED';
    if (filter === 'unsupported') return mappingStatuses.get(skill.skillKey) === 'UNSUPPORTED';
    return true;
  }), [filter, mappingStatuses, needle, skills]);
  const bulkSelection = useMemo(() => careerBulkSelectionState(visible), [visible]);
  const selectedTotalCount = useMemo(
    () => skills.filter((skill) => skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry))).length,
    [skills],
  );
  const { supportedCount, unsupportedCount } = useMemo(() => {
    let supported = 0;
    let unsupported = 0;
    for (const status of mappingStatuses.values()) {
      if (status === 'EXACT' || status === 'PARTIAL') supported += 1;
      else if (status === 'UNSUPPORTED') unsupported += 1;
    }
    return { supportedCount: supported, unsupportedCount: unsupported };
  }, [mappingStatuses]);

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
          <option value="all">Tất cả</option>
          <option value="supported">Đã có trong Catalog</option>
          <option value="unsupported">Chưa được NexEdu hỗ trợ</option>
          <option value="cv">Từ CV</option><option value="jd">Từ JD</option>
          <option value="gap">Thiếu hoặc chưa rõ bằng chứng</option><option value="review">Cần xác nhận</option>
        </Select>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-9 rounded-lg" onClick={() => { setManualFeedback(null); setEdit({ key: null, label: '' }); }} disabled={busy}>Thêm kỹ năng</Button>
    </div>
    {skills.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-muted/35 px-3.5 py-2 text-xs sm:text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-foreground tabular-nums">
          <span className="text-primary">{selectedTotalCount}</span>
          <span className="text-muted-foreground"> / {skills.length} kỹ năng được chọn</span>
        </span>
        {dataset && (
          <>
            <Badge variant="outline" className="border-emerald-300/80 bg-emerald-50/80 text-[11px] font-medium text-emerald-800">
              Có trong Catalog: {supportedCount}
            </Badge>
            {unsupportedCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter((current) => current === 'unsupported' ? 'all' : 'unsupported')}
                className="inline-flex items-center rounded-full border border-amber-300/80 bg-amber-50/90 px-2.5 py-0.5 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100/80"
              >
                Chưa có trong Catalog: {unsupportedCount}
              </button>
            )}
          </>
        )}
      </div>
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
    {dataset && unsupportedCount > 0 && (
      <div data-testid="career-unsupported-summary" role="status" className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700" />
        <p className="leading-relaxed">
          Có <strong>{unsupportedCount} kỹ năng</strong> chưa có lộ trình trong Catalog NexEdu. Các kỹ năng này vẫn được giữ nguyên — bạn có thể chọn đưa vào lộ trình làm mục tự học hoặc bổ sung từ nguồn khác.
        </p>
      </div>
    )}
    {edit && <form className="flex flex-wrap items-end gap-2 rounded-xl border border-primary/30 bg-primary/[0.03] p-3" onSubmit={(event) => {
      event.preventDefault();
      const trimmed = edit.label.trim();
      if (!validCareerSkillLabel(trimmed)) return;
      if (edit.key === null) {
        const targetKey = careerSkillIdentity(trimmed).skillKey;
        const existing = skills.find((skill) => skill.skillKey === targetKey);
        if (existing) {
          onRename(null, trimmed);
          setManualFeedback({ status: 'duplicate', text: `Kỹ năng ${existing.label} đã có trong danh sách` });
        } else {
          onRename(null, trimmed);
          setManualFeedback({ status: 'added', text: `Đã thêm ${trimmed} vào danh sách kỹ năng` });
        }
      } else {
        onRename(edit.key, trimmed);
        setManualFeedback(null);
      }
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
    {manualFeedback && (
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
          manualFeedback.status === 'added'
            ? 'border-emerald-300/80 bg-emerald-50/80 text-emerald-900'
            : 'border-amber-300/80 bg-amber-50/80 text-amber-900'
        }`}
      >
        {manualFeedback.status === 'added' ? <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-emerald-700" /> : <Info aria-hidden="true" className="size-4 shrink-0 text-amber-700" />}
        <span>{manualFeedback.text}</span>
      </div>
    )}

    {!visible.length && <div className="rounded-xl border border-dashed border-border/80 bg-background/60 px-4 py-6 text-center text-sm text-muted-foreground" role="status">
      <p>{skills.length ? 'Không có kỹ năng phù hợp bộ lọc.' : 'Chưa có kỹ năng. Hãy thêm theo tên hoặc chọn từ thư viện NexEdu.'}</p>
      {!!skills.length && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => { setQuery(''); setFilter('all'); }}>Xóa bộ lọc</Button>}
    </div>}

    {Object.entries(categoryLabels).map(([category, categoryLabel]) => {
      const members = visible.filter((skill) => skill.category === category);
      if (!members.length) return null;
      const groupBulk = careerBulkSelectionState(members);
      return <section key={category} aria-label={categoryLabel} className="overflow-hidden rounded-xl border border-border/60 bg-background/70">
        <h3 className="flex items-center justify-between border-b border-border/50 bg-muted/30 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span>{categoryLabel}</span>
          <span className="flex items-center gap-2">
            {groupBulk.eligibleSkills.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 rounded-md px-2 text-[11px] font-medium normal-case tracking-normal text-primary"
                disabled={busy}
                onClick={() => onBulkSelect(groupBulk.eligibleSkills, !groupBulk.checked)}
              >
                {groupBulk.checked ? 'Bỏ chọn nhóm' : 'Chọn nhóm'}
              </Button>
            )}
            <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">{members.length}</span>
          </span>
        </h3>
        <ul className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2">
          {members.map((skill) => {
            const coverageStatus = mappingStatuses.get(skill.skillKey) ?? 'PENDING';
            const skillAnalysis = skill.evidence.flatMap((entry) => {
              const row = analysisByReqId.get(entry.id);
              return row ? [row] : [];
            });
            const skillExperience = experience?.[skill.evidence[0]!.id] ?? '';
            const hasCatalogRef = skill.evidence.some((entry) => Boolean(catalogRefs?.[entry.id]));
            return (
              <CareerSkillRow
                key={skill.skillKey}
                skill={skill}
                peers={peersBySkillKey.get(skill.skillKey) ?? []}
                coverageStatus={coverageStatus}
                dataset={dataset}
                itemsById={itemsById}
                busy={busy}
                hasCatalogRef={hasCatalogRef}
                skillAnalysis={skillAnalysis}
                skillExperience={skillExperience}
                priorityOverride={priorities && Object.hasOwn(priorities, skill.skillKey) ? priorities[skill.skillKey] : undefined}
                preference={preferences && Object.hasOwn(preferences, skill.skillKey) ? preferences[skill.skillKey] : undefined}
                onSelect={onSelect}
                onIntent={onIntent}
                onPriority={onPriority}
                onExperience={onExperience}
                onItems={onItems}
                onStartEdit={(key, label) => setEdit({ key, label })}
                onRemove={(key) => { onRemove(key); searchInput.current?.focus(); }}
                onAddPersonalGoal={(label) => onRename(null, label)}
                evidenceText={evidenceText}
              />
            );
          })}
        </ul>
      </section>;
    })}
  </div>;
}

export function careerBulkSelectionState<T extends Pick<CareerReviewedSkill, 'evidence'>>(skills: T[]) {
  const eligibleSkills = skills.filter(skill => skill.evidence.some(entry =>
    canSelectCareerEvidence(entry) && (!entry.ambiguityReason || entry.confirmed)));
  const selectedCount = eligibleSkills.filter((skill) => skill.evidence.some((entry) => entry.confirmed && canSelectCareerEvidence(entry))).length;
  return {
    eligibleSkills,
    checked: eligibleSkills.length > 0 && selectedCount === eligibleSkills.length,
    indeterminate: selectedCount > 0 && selectedCount < eligibleSkills.length,
    disabled: eligibleSkills.length === 0,
  };
}
