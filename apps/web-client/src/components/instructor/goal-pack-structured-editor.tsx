'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type {
  ContributionAuthorKind,
  ContributionFoundationRelationKind,
  ContributionRightsBasis,
  CreatorContributionDraftMetadata,
  CreatorContributionMetadata,
} from '@lms/types';
import type { CourseDto } from '@/app/actions/instructor/types';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge/knowledge-foundation';
import type { KnowledgeNodeView } from '@lms/types';
import type {
  CreatorAssessmentReferenceDto,
  CreatorGoalPackDraftDto,
  CreatorGoalPackDraftInput,
  CreatorPracticalReferenceDto,
  CreatorRetrievalDefinitionDto,
} from '@/app/actions/instructor';
import { studyGuideFromDraft, studyGuideToInput, type StudyGuideEditorValue } from '@/lib/creator/goal-pack-study-guide';
import { Select } from '@/components/ui/select';

export type SourceReferenceForm = {
  title: string;
  uri: string;
  version: string;
  reviewedAt: string;
  locator?: string;
  useBasis?: 'REFERENCE_LINK_ONLY' | 'LICENSED_REUSE' | 'WRITTEN_PERMISSION' | 'ORIGINAL_CREATOR_CONTENT' | 'ORIGINAL_PLATFORM_CONTENT' | 'UNKNOWN';
  attribution?: string;
};

export type FoundationPracticeItemForm = {
  key: string;
  type: 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'TEXT';
  prompt: string;
  stimulus: string;
  choicesText: string;
  expectedAnswer: string;
  acceptedAnswers: string[];
  successFeedback: string;
  explanation: string;
};

export type RubricForm = { criterion: string; evidence: string };

export type UnitForm = {
  id?: string;
  key: string;
  title: string;
  order: number;
  conceptKey: string;
  summary: string;
  mentalModel: string;
  studyGuide: StudyGuideEditorValue | null | undefined;
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
  prerequisiteKeys: string[];
  assessmentClaims: string[];
  rubric: RubricForm[];
  workedExample: { input: string; expectedOutput: string; explanation: string };
  practiceItems: FoundationPracticeItemForm[];
  sourceReferences: SourceReferenceForm[];
  freshnessAt: string;
  estimatedMinutes: number;
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
};

export type CriterionForm = {
  key: string;
  source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL';
  producerVersionId: string;
  minScore: string;
  itemKeys: string[];
  rubricKeys: string[];
  retrievalItemIds: string[];
};

export type RequirementForm = {
  claimKey: string;
  courseOutcome: string;
  description: string;
  conceptKeys: string[];
  skillKeys: string[];
  unitKeys: string[];
  criteria: CriterionForm[];
};

export type GoalPackEditorState = {
  key: string;
  title: string;
  description: string;
  goalId: CreatorGoalPackDraftInput['goalId'];
  targetClaims: string[];
  requirements: RequirementForm[];
  prerequisites: string[];
  sourceReferences: SourceReferenceForm[];
  units: UnitForm[];
  contributionMetadata?: CreatorContributionDraftMetadata | null;
};

export function firstUnitMissingConceptKeyIndex(value: GoalPackEditorState): number | null {
  const index = value.units.findIndex((unit) => unit.conceptKey.trim().length < 2);
  return index < 0 ? null : index;
}

type Props = {
  value: GoalPackEditorState;
  onChange: (value: GoalPackEditorState) => void;
  courses: CourseDto[];
  assessmentReferences: Record<string, CreatorAssessmentReferenceDto[]>;
  practicalReferences: CreatorPracticalReferenceDto[];
  retrievalDefinitions: CreatorRetrievalDefinitionDto[];
  editable: boolean;
  showContributionControls?: boolean;
  contributionAuthorKind?: ContributionAuthorKind;
  contributionMetadataPersisted?: boolean;
};

const CONTRIBUTION_RIGHTS_BASIS_OPTIONS: Array<{ value: ContributionRightsBasis; label: string }> = [
  { value: 'ORIGINAL_CREATOR_CONTENT', label: 'Nội dung nguyên gốc do Creator tạo' },
  { value: 'ORIGINAL_PLATFORM_CONTENT', label: 'Nội dung nguyên gốc thuộc nền tảng' },
  { value: 'LICENSED_REUSE', label: 'Được cấp phép tái sử dụng' },
  { value: 'WRITTEN_PERMISSION', label: 'Có chấp thuận bằng văn bản' },
  { value: 'UNKNOWN', label: 'Chưa xác minh' },
];

const CONTRIBUTION_RELATION_OPTIONS: Array<{ value: ContributionFoundationRelationKind; label: string }> = [
  { value: 'ALTERNATIVE_EXPLANATION', label: 'Cách giải thích thay thế' },
  { value: 'ADDITIONAL_PRACTICE', label: 'Bài luyện tập bổ sung' },
  { value: 'DEEPER_SCOPE', label: 'Phạm vi chuyên sâu hơn' },
  { value: 'OUTSIDE_SUPPORTED_SCOPE', label: 'Ngoài phạm vi Foundation được hỗ trợ' },
  { value: 'CORRECTION_PROPOSAL', label: 'Đề xuất sửa nội dung' },
];

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function localDateTime(value: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 16);
}

function isoDateTime(value: string) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

function sourceReference(value?: unknown): SourceReferenceForm {
  const record = objectValue(value);
  return {
    title: typeof record.title === 'string' ? record.title : '',
    uri: typeof record.uri === 'string' ? record.uri : '',
    version: typeof record.version === 'string' ? record.version : '',
    reviewedAt: typeof record.reviewedAt === 'string' ? record.reviewedAt : '',
    locator: typeof record.locator === 'string' ? record.locator : '',
    useBasis: ['REFERENCE_LINK_ONLY', 'LICENSED_REUSE', 'WRITTEN_PERMISSION', 'ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT', 'UNKNOWN'].includes(String(record.useBasis)) ? record.useBasis as SourceReferenceForm['useBasis'] : undefined,
    attribution: typeof record.attribution === 'string' ? record.attribution : '',
  };
}

function foundationPracticeItem(value?: unknown, index = 0): FoundationPracticeItemForm {
  const record = objectValue(value);
  const type = record.type === 'TRUE_FALSE' || record.type === 'TEXT' ? record.type : 'MULTIPLE_CHOICE';
  const choices = Array.isArray(record.choices) ? record.choices.flatMap((candidate) => {
    const choice = objectValue(candidate);
    return typeof choice.key === 'string' && typeof choice.text === 'string' ? [`${choice.key}|${choice.text}`] : [];
  }) : [];
  return {
    key: typeof record.key === 'string' ? record.key : `PRACTICE_${index + 1}`,
    type,
    prompt: typeof record.prompt === 'string' ? record.prompt : '',
    stimulus: typeof record.stimulus === 'string' ? record.stimulus : '',
    choicesText: choices.join('\n'),
    expectedAnswer: typeof record.expectedAnswer === 'string' ? record.expectedAnswer : '',
    acceptedAnswers: strings(record.acceptedAnswers),
    successFeedback: typeof record.successFeedback === 'string' ? record.successFeedback : '',
    explanation: typeof record.explanation === 'string' ? record.explanation : '',
  };
}

function rubric(value?: unknown): RubricForm {
  const record = objectValue(value);
  return {
    criterion: typeof record.criterion === 'string' ? record.criterion : '',
    evidence: typeof record.evidence === 'string' ? record.evidence : '',
  };
}

function unitForm(value?: unknown, index = 0): UnitForm {
  const record = objectValue(value);
  const blueprint = objectValue(record.assessmentBlueprint);
  const example = objectValue(record.workedExample);
  return {
    id: typeof record.id === 'string' ? record.id : undefined,
    key: typeof record.key === 'string' ? record.key : `UNIT_${index + 1}`,
    title: typeof record.title === 'string' ? record.title : '',
    order: typeof record.order === 'number' ? record.order : index,
    conceptKey: typeof record.conceptKey === 'string' ? record.conceptKey : '',
    summary: typeof record.summary === 'string' ? record.summary : '',
    mentalModel: typeof record.mentalModel === 'string' ? record.mentalModel : '',
    studyGuide: studyGuideFromDraft(record.studyGuide),
    examples: strings(record.examples),
    counterexamples: strings(record.counterexamples),
    misconceptions: strings(record.misconceptions),
    tradeoffs: strings(record.tradeoffs),
    verificationCues: strings(record.verificationCues),
    prerequisiteKeys: strings(record.prerequisiteKeys),
    assessmentClaims: strings(blueprint.claims),
    rubric: Array.isArray(blueprint.rubric) ? blueprint.rubric.map((item) => rubric(item)) : [],
    workedExample: {
      input: typeof example.input === 'string' ? example.input : '',
      expectedOutput: typeof example.expectedOutput === 'string' ? example.expectedOutput : '',
      explanation: typeof example.explanation === 'string' ? example.explanation : '',
    },
    practiceItems: Array.isArray(record.practiceItems) ? record.practiceItems.map((item, itemIndex) => foundationPracticeItem(item, itemIndex)) : [],
    sourceReferences: Array.isArray(record.sourceReferences) ? record.sourceReferences.map((item) => sourceReference(item)) : [],
    freshnessAt: typeof record.freshnessAt === 'string' ? record.freshnessAt : '',
    estimatedMinutes: typeof record.estimatedMinutes === 'number' ? record.estimatedMinutes : 15,
    courseId: typeof record.courseId === 'string' ? record.courseId : '',
    courseVersionId: typeof record.courseVersionId === 'string' ? record.courseVersionId : '',
    lessonVersionId: typeof record.lessonVersionId === 'string' ? record.lessonVersionId : '',
  };
}

function criterionForm(value?: unknown, index = 0): CriterionForm {
  const record = objectValue(value);
  const source = record.source === 'PRACTICAL' || record.source === 'RETRIEVAL' ? record.source : 'OBJECTIVE';
  return {
    key: typeof record.key === 'string' ? record.key : `criterion-${index + 1}`,
    source,
    producerVersionId: typeof record.producerVersionId === 'string' ? record.producerVersionId : '',
    minScore: typeof record.minScore === 'number' ? String(record.minScore) : '',
    itemKeys: strings(record.itemKeys),
    rubricKeys: strings(record.rubricKeys),
    retrievalItemIds: strings(record.retrievalItemIds),
  };
}

function requirementForm(value?: unknown, index = 0): RequirementForm {
  const record = objectValue(value);
  return {
    claimKey: typeof record.claimKey === 'string' ? record.claimKey : `claim-${index + 1}`,
    courseOutcome: typeof record.courseOutcome === 'string' ? record.courseOutcome : '',
    description: typeof record.description === 'string' ? record.description : '',
    conceptKeys: strings(record.conceptKeys),
    skillKeys: strings(record.skillKeys),
    unitKeys: strings(record.unitKeys),
    criteria: Array.isArray(record.criteria) ? record.criteria.map((item, itemIndex) => criterionForm(item, itemIndex)) : [],
  };
}

function stripContributionAuthorSnapshot(value?: CreatorContributionMetadata | null): CreatorContributionDraftMetadata | null {
  if (!value) return null;
  return contributionMetadataDraftInput(value, value.author.kind);
}

function contributionMetadataDraftInput(value: CreatorContributionDraftMetadata, authorKind: ContributionAuthorKind): CreatorContributionDraftMetadata {
  return {
    schemaVersion: value.schemaVersion,
    author: { kind: authorKind },
    scopeSummary: value.scopeSummary,
    rights: {
      basis: value.rights.basis,
      evidenceReference: value.rights.evidenceReference,
      hostingGranted: value.rights.hostingGranted,
      retainPublishedVersions: value.rights.retainPublishedVersions,
      maintenanceAllowed: value.rights.maintenanceAllowed,
      terms: value.rights.terms,
    },
    relations: value.relations.map((relation) => ({
      kind: relation.kind,
      ...(relation.foundationPackVersionId !== undefined ? { foundationPackVersionId: relation.foundationPackVersionId } : {}),
      ...(relation.foundationUnitId !== undefined ? { foundationUnitId: relation.foundationUnitId } : {}),
      ...(relation.knowledgeTarget !== undefined ? { knowledgeTarget: { ...relation.knowledgeTarget } } : {}),
      rationale: relation.rationale,
    })),
  };
}

function emptyContributionMetadata(kind: ContributionAuthorKind): CreatorContributionDraftMetadata {
  return {
    schemaVersion: 1,
    author: { kind },
    scopeSummary: '',
    rights: {
      basis: 'UNKNOWN',
      evidenceReference: '',
      hostingGranted: false,
      retainPublishedVersions: false,
      maintenanceAllowed: false,
      terms: '',
    },
    relations: [],
  };
}

function editorContributionMetadata(draft?: CreatorGoalPackDraftDto | null, newDraftAuthorKind?: ContributionAuthorKind) {
  if (draft) {
    return draft.contributionMetadata === undefined ? undefined : stripContributionAuthorSnapshot(draft.contributionMetadata);
  }
  return newDraftAuthorKind ? emptyContributionMetadata(newDraftAuthorKind) : undefined;
}

export function draftToEditorState(draft?: CreatorGoalPackDraftDto | null, newDraftAuthorKind?: ContributionAuthorKind): GoalPackEditorState {
  return {
    key: draft?.key ?? '',
    title: draft?.title ?? '',
    description: draft?.description ?? '',
    goalId: (draft?.goalId as GoalPackEditorState['goalId']) ?? 'FOUNDATION',
    targetClaims: strings(draft?.targetClaims),
    requirements: Array.isArray(draft?.requirements) ? draft.requirements.map((item, index) => requirementForm(item, index)) : [],
    prerequisites: strings(draft?.prerequisites),
    sourceReferences: Array.isArray(draft?.sourceReferences) ? draft.sourceReferences.map((item) => sourceReference(item)) : [],
    units: Array.isArray(draft?.units) ? draft.units.map((item, index) => unitForm(item, index)) : [],
    contributionMetadata: editorContributionMetadata(draft, newDraftAuthorKind),
  };
}

function cleanArray(items: string[]) {
  return items.map((item) => item.trim()).filter(Boolean);
}

function sourceReferenceInput(value: SourceReferenceForm) {
  return {
    title: value.title.trim(),
    uri: value.uri.trim(),
    version: value.version.trim(),
    reviewedAt: isoDateTime(value.reviewedAt),
    ...(value.locator?.trim() ? { locator: value.locator.trim() } : {}),
    ...(value.useBasis ? { useBasis: value.useBasis } : {}),
    ...(value.attribution?.trim() ? { attribution: value.attribution.trim() } : {}),
  };
}

function foundationPracticeItemInput(value: FoundationPracticeItemForm) {
  const choices = value.choicesText.split('\n').map((line) => {
    const [key, ...text] = line.split('|');
    return { key: key.trim(), text: text.join('|').trim() };
  }).filter((choice) => choice.key && choice.text);
  return {
    key: value.key.trim().toUpperCase(),
    type: value.type,
    prompt: value.prompt.trim(),
    ...(value.stimulus.trim() ? { stimulus: value.stimulus.trim() } : {}),
    ...(choices.length > 0 ? { choices } : {}),
    expectedAnswer: value.expectedAnswer.trim(),
    acceptedAnswers: cleanArray(value.acceptedAnswers),
    successFeedback: value.successFeedback.trim(),
    explanation: value.explanation.trim(),
  };
}

function unitInput(value: UnitForm) {
  return {
    key: value.key.trim().toUpperCase(),
    title: value.title.trim(),
    order: value.order,
    conceptKey: value.conceptKey.trim(),
    summary: value.summary.trim(),
    mentalModel: value.mentalModel.trim(),
    ...(value.studyGuide !== undefined ? { studyGuide: studyGuideToInput(value.studyGuide) } : {}),
    examples: cleanArray(value.examples),
    counterexamples: cleanArray(value.counterexamples),
    misconceptions: cleanArray(value.misconceptions),
    tradeoffs: cleanArray(value.tradeoffs),
    verificationCues: cleanArray(value.verificationCues),
    prerequisiteKeys: cleanArray(value.prerequisiteKeys),
    assessmentBlueprint: { claims: cleanArray(value.assessmentClaims), rubric: value.rubric.map((item) => ({ criterion: item.criterion.trim(), evidence: item.evidence.trim() })) },
    ...((value.workedExample.input.trim() || value.workedExample.expectedOutput.trim() || value.workedExample.explanation.trim()) ? { workedExample: { input: value.workedExample.input.trim(), expectedOutput: value.workedExample.expectedOutput.trim(), explanation: value.workedExample.explanation.trim() } } : {}),
    practiceItems: value.practiceItems.map(foundationPracticeItemInput),
    sourceReferences: value.sourceReferences.map(sourceReferenceInput),
    freshnessAt: isoDateTime(value.freshnessAt),
    estimatedMinutes: value.estimatedMinutes,
    courseId: value.courseId.trim() || null,
    courseVersionId: value.courseVersionId.trim() || null,
    lessonVersionId: value.lessonVersionId.trim() || null,
  };
}

export function editorStateToInput(value: GoalPackEditorState, options: { includeContributionMetadata?: boolean; contributionAuthorKind?: ContributionAuthorKind } = {}): CreatorGoalPackDraftInput {
  return {
    key: value.key.trim().toUpperCase(),
    title: value.title.trim(),
    description: value.description.trim() || null,
    goalId: value.goalId,
    ...(options.includeContributionMetadata && value.contributionMetadata !== undefined ? {
      contributionMetadata: value.contributionMetadata
        ? contributionMetadataDraftInput(value.contributionMetadata, options.contributionAuthorKind ?? value.contributionMetadata.author.kind)
        : null,
    } : {}),
    targetClaims: cleanArray(value.targetClaims),
    requirements: value.requirements.map((requirement) => ({
      claimKey: requirement.claimKey.trim().toLowerCase(),
      ...(requirement.courseOutcome.trim() ? { courseOutcome: requirement.courseOutcome.trim() } : {}),
      description: requirement.description.trim(),
      conceptKeys: cleanArray(requirement.conceptKeys),
      skillKeys: cleanArray(requirement.skillKeys),
      unitKeys: cleanArray(requirement.unitKeys),
      criteria: requirement.criteria.map((criterion) => ({
        key: criterion.key.trim().toLowerCase(),
        source: criterion.source,
        ...(criterion.producerVersionId.trim() ? { producerVersionId: criterion.producerVersionId.trim() } : {}),
        ...(criterion.minScore.trim() ? { minScore: Number(criterion.minScore) } : {}),
        ...(criterion.source === 'OBJECTIVE' ? { itemKeys: cleanArray(criterion.itemKeys) } : {}),
        ...(criterion.source === 'PRACTICAL' ? { rubricKeys: cleanArray(criterion.rubricKeys) } : {}),
        ...(criterion.source === 'RETRIEVAL' ? { retrievalItemIds: cleanArray(criterion.retrievalItemIds) } : {}),
      })),
    })),
    prerequisites: cleanArray(value.prerequisites),
    sourceReferences: value.sourceReferences.map(sourceReferenceInput),
    units: value.units.map(unitInput),
  };
}

function emptySourceReference(): SourceReferenceForm {
  return { title: '', uri: '', version: '', reviewedAt: new Date().toISOString(), locator: '' };
}

function emptyUnit(index: number): UnitForm {
  return {
    key: `UNIT_${index + 1}`,
    title: '',
    order: index,
    conceptKey: '',
    summary: '',
    mentalModel: '',
    studyGuide: undefined,
    examples: [],
    counterexamples: [],
    misconceptions: [],
    tradeoffs: [],
    verificationCues: [],
    prerequisiteKeys: [],
    assessmentClaims: [],
    rubric: [],
    workedExample: { input: '', expectedOutput: '', explanation: '' },
    practiceItems: [],
    sourceReferences: [],
    freshnessAt: new Date().toISOString(),
    estimatedMinutes: 15,
    courseId: '',
    courseVersionId: '',
    lessonVersionId: '',
  };
}

function emptyRequirement(index: number): RequirementForm {
  return { claimKey: `claim-${index + 1}`, courseOutcome: '', description: '', conceptKeys: [], skillKeys: [], unitKeys: [], criteria: [] };
}

function emptyCriterion(index: number): CriterionForm {
  return { key: `criterion-${index + 1}`, source: 'OBJECTIVE', producerVersionId: '', minScore: '', itemKeys: [], rubricKeys: [], retrievalItemIds: [] };
}

function emptyPracticeItem(index: number): FoundationPracticeItemForm {
  return { key: `PRACTICE_${index + 1}`, type: 'MULTIPLE_CHOICE', prompt: '', stimulus: '', choicesText: '', expectedAnswer: '', acceptedAnswers: [], successFeedback: '', explanation: '' };
}

function ListField({ label, value, onChange, disabled, placeholder }: { label: string; value: string[]; onChange: (value: string[]) => void; disabled: boolean; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Textarea disabled={disabled} value={value.join('\n')} onChange={(event) => onChange(event.target.value.split('\n'))} placeholder={placeholder} className="min-h-20 text-xs" />
    </div>
  );
}

function SourceReferenceFields({ value, onChange, onRemove, disabled }: { value: SourceReferenceForm; onChange: (value: SourceReferenceForm) => void; onRemove?: () => void; disabled: boolean }) {
  const fieldId = useId();
  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-background/50 p-3">
      <div className="grid gap-2 md:grid-cols-[1fr_1.4fr_0.7fr_0.9fr_auto]">
        <Input disabled={disabled} value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="Tên nguồn" aria-label="Tên nguồn" />
        <Input disabled={disabled} value={value.uri} onChange={(event) => onChange({ ...value, uri: event.target.value })} placeholder="https://..." aria-label="URI nguồn" />
        <Input disabled={disabled} value={value.version} onChange={(event) => onChange({ ...value, version: event.target.value })} placeholder="Version" aria-label="Version nguồn" />
        <div className="relative"><Label htmlFor={`${fieldId}-reviewed-at`} className="sr-only">Ngày review nguồn</Label><Input id={`${fieldId}-reviewed-at`} disabled={disabled} type="datetime-local" value={localDateTime(value.reviewedAt)} onChange={(event) => onChange({ ...value, reviewedAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} /></div>
        {onRemove && <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={onRemove} aria-label="Xóa source reference"><Trash2 className="size-4" /></Button>}
      </div>
      <Input disabled={disabled} value={value.locator ?? ''} onChange={(event) => onChange({ ...value, locator: event.target.value })} placeholder="Mục hoặc đoạn đối chiếu" aria-label="Vị trí đối chiếu trong nguồn" />
      <div className="grid gap-2 md:grid-cols-[0.75fr_1fr]">
        <label className="space-y-1 text-xs"><span className="font-semibold">Cơ sở sử dụng</span><Select disabled={disabled} value={value.useBasis ?? ''} onChange={(event) => onChange({ ...value, useBasis: (event.target.value || undefined) as SourceReferenceForm['useBasis'] })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn cơ sở sử dụng</option><option value="REFERENCE_LINK_ONLY">Chỉ dẫn liên kết</option><option value="LICENSED_REUSE">Được cấp phép tái sử dụng</option><option value="WRITTEN_PERMISSION">Có chấp thuận bằng văn bản</option><option value="ORIGINAL_CREATOR_CONTENT">Nội dung nguyên gốc do Creator tạo</option><option value="ORIGINAL_PLATFORM_CONTENT">Nội dung NEXEDU tự biên soạn</option><option value="UNKNOWN">Chưa xác minh</option></Select></label>
        <label className="space-y-1 text-xs"><span className="font-semibold">Ghi nhận nguồn/quyền dùng</span><Input disabled={disabled} value={value.attribution ?? ''} onChange={(event) => onChange({ ...value, attribution: event.target.value })} placeholder="Ví dụ: NEXEDU tự biên soạn; nguồn ngoài chỉ được liên kết." aria-label="Ghi nhận nguồn và cơ sở sử dụng" /></label>
      </div>
    </div>
  );
}

function ContributionMetadataFields({ value, onChange, disabled, authorKind, canRemove }: {
  value: CreatorContributionDraftMetadata | null;
  onChange: (value: CreatorContributionDraftMetadata | null) => void;
  disabled: boolean;
  authorKind: ContributionAuthorKind;
  canRemove: boolean;
}) {
  const [knowledgeNodes, setKnowledgeNodes] = useState<KnowledgeNodeView[]>([]);
  const [graphRevision, setGraphRevision] = useState<number | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getPublicKnowledgeGraph().then((result) => {
      if (!active) return;
      if (!result.success || !result.data) {
        setGraphError(result.message || 'Knowledge Graph chưa tải được.');
        return;
      }
      setKnowledgeNodes(result.data.nodes.filter((node) => node.status === 'PUBLISHED' && (node.kind === 'MODULE' || node.kind === 'UNIT')));
      setGraphRevision(result.data.graphRevision);
      setGraphError(null);
    }).catch(() => {
      if (active) setGraphError('Knowledge Graph chưa tải được. Hãy tải lại trang để thử lại.');
    });
    return () => { active = false; };
  }, []);

  const updateMetadata = (patch: Partial<CreatorContributionDraftMetadata>) => {
    if (!value) return;
    onChange({ ...value, ...patch, author: { kind: authorKind } });
  };
  const updateRights = (patch: Partial<CreatorContributionDraftMetadata['rights']>) => {
    if (!value) return;
    updateMetadata({ rights: { ...value.rights, ...patch } });
  };
  const authorDescription = authorKind === 'PLATFORM'
    ? 'NEXEDU là tác giả nền tảng; hệ thống dùng danh tính nền tảng hiện có.'
    : 'Tác giả là tài khoản Creator đang đăng nhập. NEXEDU gắn ID và tên hiển thị khi lưu.';

  return (
    <section className="space-y-3 rounded-xl border border-border/60 bg-white/40 p-4" aria-labelledby="contribution-metadata-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="contribution-metadata-title" className="text-sm font-bold">Tác giả, phạm vi và quyền sử dụng</h2>
          <p className="mt-1 text-xs text-muted-foreground">Metadata thuộc snapshot của version. Bản nháp có thể để trống hoặc ghi nhận quyền chưa xác minh; điều này không xác nhận duyệt nội dung.</p>
        </div>
        {value && canRemove ? (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>Gỡ metadata</Button>
        ) : !value ? (
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange(emptyContributionMetadata(authorKind))}>Thêm metadata</Button>
        ) : null}
      </div>
      {!value ? <p className="text-xs text-muted-foreground">Version này chưa có metadata đóng góp. Khi thêm, tên và ID tác giả được lấy từ danh tính hiện có, không nhập thủ công.</p> : (
        <div className="space-y-4 border-t border-border/50 pt-4">
          <div className="rounded-lg bg-primary/5 px-3 py-2 text-xs text-muted-foreground"><span className="font-semibold text-foreground">Tác giả:</span> {authorKind === 'PLATFORM' ? 'NEXEDU' : 'Creator'} · {authorDescription}</div>
          <div className="space-y-1.5">
            <Label htmlFor="contribution-scope-summary" className="text-xs">Phạm vi đóng góp</Label>
            <Textarea id="contribution-scope-summary" disabled={disabled} value={value.scopeSummary} onChange={(event) => updateMetadata({ scopeSummary: event.target.value })} placeholder="Nêu phần nội dung do tác giả đóng góp và giới hạn của nó." />
          </div>
          <fieldset className="space-y-3 rounded-lg border border-border/60 bg-background/45 p-3">
            <legend className="px-1 text-xs font-bold">Cơ sở quyền sử dụng</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="space-y-1 text-xs"><span className="font-semibold">Cơ sở</span><Select disabled={disabled} value={value.rights.basis} onChange={(event) => updateRights({ basis: event.target.value as ContributionRightsBasis })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{CONTRIBUTION_RIGHTS_BASIS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></label>
              <div className="space-y-1"><Label htmlFor="contribution-rights-reference" className="text-xs">Tham chiếu bằng chứng quyền (không chứa bí mật)</Label><Input id="contribution-rights-reference" disabled={disabled} value={value.rights.evidenceReference} onChange={(event) => updateRights({ evidenceReference: event.target.value })} placeholder="URL công khai hoặc mã hồ sơ" /></div>
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <label className="flex items-start gap-2 rounded-md border border-border/50 px-3 py-2 text-xs"><input type="checkbox" disabled={disabled} checked={value.rights.hostingGranted} onChange={(event) => updateRights({ hostingGranted: event.target.checked })} /><span>Cho phép NEXEDU lưu trữ và đăng nội dung này.</span></label>
              <label className="flex items-start gap-2 rounded-md border border-border/50 px-3 py-2 text-xs"><input type="checkbox" disabled={disabled} checked={value.rights.retainPublishedVersions} onChange={(event) => updateRights({ retainPublishedVersions: event.target.checked })} /><span>Cho phép lưu các version đã xuất bản.</span></label>
              <label className="flex items-start gap-2 rounded-md border border-border/50 px-3 py-2 text-xs"><input type="checkbox" disabled={disabled} checked={value.rights.maintenanceAllowed} onChange={(event) => updateRights({ maintenanceAllowed: event.target.checked })} /><span>Cho phép bảo trì hoặc sửa lỗi nội dung.</span></label>
            </div>
            <div className="space-y-1.5"><Label htmlFor="contribution-rights-terms" className="text-xs">Điều khoản hoặc giới hạn quyền dùng</Label><Textarea id="contribution-rights-terms" disabled={disabled} value={value.rights.terms} onChange={(event) => updateRights({ terms: event.target.value })} placeholder="Ghi phạm vi cấp quyền, điều kiện lưu trữ hoặc giới hạn sửa đổi." /></div>
          </fieldset>
          <fieldset className="space-y-3 rounded-lg border border-border/60 bg-background/45 p-3">
            <legend className="px-1 text-xs font-bold">Quan hệ Foundation / Knowledge</legend>
            <p className="text-[11px] text-muted-foreground">Ghim đúng version Foundation và Unit khi quan hệ cần đối chiếu. Ngoài phạm vi được hỗ trợ có thể không ghim version. Quan hệ không tự cấp coverage, mastery hay evidence tương đương.</p>
            <p className="text-[11px] text-muted-foreground">Mỗi quan hệ chọn một target: version Foundation cũ hoặc Knowledge Module/Unit theo graph revision hiện tại.</p>
            {graphError ? <p role="status" className="text-xs text-amber-800">{graphError} Bạn vẫn có thể dùng target Foundation version.</p> : null}
            {value.relations.map((relation, index) => (
              <div key={`contribution-relation-${index}`} className="space-y-2 rounded-lg border border-border/50 bg-background/60 p-3">
                <div className="grid gap-2 md:grid-cols-[1fr_auto]">
                  <label className="space-y-1 text-xs"><span className="font-semibold">Loại quan hệ</span><Select disabled={disabled} value={relation.kind} onChange={(event) => updateMetadata({ relations: value.relations.map((item, itemIndex) => itemIndex === index ? { ...item, kind: event.target.value as ContributionFoundationRelationKind } : item) })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{CONTRIBUTION_RELATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select></label>
                  <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={() => updateMetadata({ relations: value.relations.filter((_, itemIndex) => itemIndex !== index) })} aria-label={`Xóa quan hệ Foundation ${index + 1}`}><Trash2 className="size-4" /></Button>
                </div>
                <label className="block space-y-1 text-xs"><span className="font-semibold">Knowledge Module hoặc Unit (tuỳ chọn)</span><Select aria-label={`Knowledge Module hoặc Unit của quan hệ ${index + 1}`} disabled={disabled || !graphRevision} value={relation.knowledgeTarget?.nodeId ?? ''} onChange={(event) => {
                  const selectedNode = knowledgeNodes.find((node) => node.id === event.target.value);
                  updateMetadata({ relations: value.relations.map((item, itemIndex) => itemIndex === index ? {
                    ...item,
                    ...(selectedNode && graphRevision ? { knowledgeTarget: { nodeId: selectedNode.id, nodeKind: selectedNode.kind as 'MODULE' | 'UNIT', graphRevision } } : { knowledgeTarget: undefined }),
                    ...(selectedNode ? { foundationPackVersionId: undefined, foundationUnitId: undefined } : {}),
                  } : item) });
                }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                  <option value="">Không ghim Knowledge target</option>
                  {relation.knowledgeTarget && !knowledgeNodes.some((node) => node.id === relation.knowledgeTarget?.nodeId) ? <option value={relation.knowledgeTarget.nodeId}>{relation.knowledgeTarget.nodeKind} · {relation.knowledgeTarget.nodeId} · revision {relation.knowledgeTarget.graphRevision} (không còn trong graph hiện tại)</option> : null}
                  {knowledgeNodes.map((node) => <option key={node.id} value={node.id}>{node.kind} · {node.title}</option>)}
                </Select><span className="block text-[11px] text-muted-foreground">Đã chọn Knowledge target thì các trường Foundation bên dưới được bỏ qua. Target được xác minh lại khi publish.</span></label>
                <div className="grid gap-2 md:grid-cols-2"><div className="space-y-1"><Label htmlFor={`contribution-foundation-version-${index}`} className="text-xs">Foundation version ID (tuỳ chọn khi ngoài phạm vi)</Label><Input id={`contribution-foundation-version-${index}`} disabled={disabled || Boolean(relation.knowledgeTarget)} value={relation.foundationPackVersionId ?? ''} onChange={(event) => updateMetadata({ relations: value.relations.map((item, itemIndex) => itemIndex === index ? { ...item, foundationPackVersionId: event.target.value || undefined, knowledgeTarget: undefined } : item) })} placeholder="ID của version Foundation cụ thể" /></div><div className="space-y-1"><Label htmlFor={`contribution-foundation-unit-${index}`} className="text-xs">Foundation Unit ID (tuỳ chọn)</Label><Input id={`contribution-foundation-unit-${index}`} disabled={disabled || Boolean(relation.knowledgeTarget)} value={relation.foundationUnitId ?? ''} onChange={(event) => updateMetadata({ relations: value.relations.map((item, itemIndex) => itemIndex === index ? { ...item, foundationUnitId: event.target.value || undefined, knowledgeTarget: undefined } : item) })} placeholder="ID của Unit thuộc version đã ghim" /></div></div>
                <div className="space-y-1"><Label htmlFor={`contribution-relation-rationale-${index}`} className="text-xs">Lý do của quan hệ</Label><Textarea id={`contribution-relation-rationale-${index}`} disabled={disabled} value={relation.rationale} onChange={(event) => updateMetadata({ relations: value.relations.map((item, itemIndex) => itemIndex === index ? { ...item, rationale: event.target.value } : item) })} placeholder="Giải thích phần liên quan và giới hạn của đối chiếu." /></div>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => updateMetadata({ relations: [...value.relations, { kind: 'ALTERNATIVE_EXPLANATION', rationale: '' }] })}><Plus className="mr-1.5 size-3.5" />Thêm quan hệ</Button>
          </fieldset>
        </div>
      )}
    </section>
  );
}

function CheckboxList({ values, options, onChange, disabled, emptyLabel }: { values: string[]; options: string[]; onChange: (value: string[]) => void; disabled: boolean; emptyLabel: string }) {
  if (options.length === 0) return <p className="text-[11px] text-muted-foreground">{emptyLabel}</p>;
  return (
    <div className="grid gap-1 md:grid-cols-2">
      {options.map((option) => (
        <label key={option} className="flex items-center gap-2 rounded-md border border-border/50 px-2 py-1.5 text-xs">
          <input type="checkbox" disabled={disabled} checked={values.includes(option)} onChange={(event) => onChange(event.target.checked ? [...values, option] : values.filter((item) => item !== option))} />
          <span className="truncate">{option}</span>
        </label>
      ))}
    </div>
  );
}

function rubricKeys(value: unknown): string[] {
  return Array.isArray(value) ? value.flatMap((item) => {
    const record = objectValue(item);
    return typeof record.key === 'string' ? [record.key] : [];
  }) : [];
}

export function GoalPackStructuredEditor({ value, onChange, courses, assessmentReferences, practicalReferences, retrievalDefinitions, editable, showContributionControls = false, contributionAuthorKind = 'CREATOR', contributionMetadataPersisted = false }: Props) {
  const update = (patch: Partial<GoalPackEditorState>) => onChange({ ...value, ...patch });
  const publishedCourses = courses.filter((course) => course.activeVersionId);

  const updateUnit = (index: number, patch: Partial<UnitForm>) => update({ units: value.units.map((unit, itemIndex) => itemIndex === index ? { ...unit, ...patch } : unit) });
  const updateRequirement = (index: number, patch: Partial<RequirementForm>) => update({ requirements: value.requirements.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });

  return (
    <div className="space-y-5 border-t border-border/60 pt-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">Nội dung kiến thức public</h2>
          <p className="text-xs text-muted-foreground">Unit có thể xuất bản độc lập miễn phí; chỉ gắn Course khi nội dung thuộc một bài học cụ thể.</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => update({ units: [...value.units, emptyUnit(value.units.length)] })}><Plus className="mr-1.5 size-3.5" /> Thêm unit</Button>
      </div>

      {showContributionControls && <ContributionMetadataFields value={value.contributionMetadata ?? null} onChange={(contributionMetadata) => update({ contributionMetadata })} disabled={!editable} authorKind={contributionAuthorKind} canRemove={!contributionMetadataPersisted} />}

      <Card className="rounded-xl border-white/60 bg-white/40">
        <CardHeader className="pb-3"><CardTitle className="text-sm">Nguồn tham khảo chung (tuỳ chọn)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {value.sourceReferences.map((reference, index) => <SourceReferenceFields key={`pack-source-${index}`} value={reference} disabled={!editable} onChange={(next) => update({ sourceReferences: value.sourceReferences.map((item, itemIndex) => itemIndex === index ? next : item) })} onRemove={() => update({ sourceReferences: value.sourceReferences.filter((_, itemIndex) => itemIndex !== index) })} />)}
          <Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => update({ sourceReferences: [...value.sourceReferences, emptySourceReference()] })}><Plus className="mr-1.5 size-3.5" /> Thêm nguồn</Button>
        </CardContent>
      </Card>

      {value.units.map((unit, index) => {
        const prerequisiteOptions = value.units.filter((candidate) => candidate.key !== unit.key);
        const selectedCourse = courses.find((course) => course.id === unit.courseId);
        return (
        <Card key={`unit-${index}`} className="rounded-xl border-primary/15 bg-white/45">
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <CardTitle className="text-sm">Unit {index + 1}</CardTitle>
            <Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => update({ units: value.units.filter((_, itemIndex) => itemIndex !== index) })} aria-label={`Xóa unit ${index + 1}`}><Trash2 className="size-4" /></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5"><Label className="text-xs">Tiêu đề Unit</Label><Input disabled={!editable} value={unit.title} onChange={(event) => updateUnit(index, { title: event.target.value })} placeholder="Ví dụ: Khi nào nên thử lại request?" /></div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-course-${index}`} className="text-xs">Course liên kết (tuỳ chọn)</Label><Select id={`goal-pack-unit-course-${index}`} aria-label="Course liên kết (tuỳ chọn)" disabled={!editable} value={unit.courseId} onChange={(event) => { const nextCourseId = event.target.value; const course = publishedCourses.find((item) => item.id === nextCourseId); update({ units: value.units.map((item, itemIndex) => itemIndex === index ? { ...item, courseId: nextCourseId, courseVersionId: course?.activeVersionId ?? '', lessonVersionId: '' } : item), requirements: value.requirements.map((requirement) => requirement.unitKeys.includes(unit.key) ? { ...requirement, courseOutcome: '' } : requirement) }); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Không gắn Course — public độc lập</option>{publishedCourses.map((course) => <option key={course.id} value={course.id}>{course.title} · v{course.activeVersionNumber ?? '?'}</option>)}</Select><p className="text-[11px] text-muted-foreground">Nội dung không gắn Course vẫn được đọc miễn phí khi xuất bản.</p></div>
              {unit.courseId && <div className="space-y-1.5"><Label className="text-xs">Course version đã ghim</Label><Input disabled value={unit.courseVersionId} placeholder="Tự động lấy phiên bản đã publish" /></div>}
            </div>
            <details id={`goal-pack-unit-mapping-${index}`} className="rounded-lg border border-border/60 bg-background/35 p-3"><summary className="cursor-pointer text-xs font-semibold">Ánh xạ kỹ thuật (Concept key bắt buộc)</summary><div className="mt-3 grid gap-3 md:grid-cols-3"><div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-key-${index}`} className="text-xs">Unit key</Label><Input id={`goal-pack-unit-key-${index}`} disabled={!editable} value={unit.key} onChange={(event) => updateUnit(index, { key: event.target.value.toUpperCase() })} placeholder="HTTP_RETRY" /></div><div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-order-${index}`} className="text-xs">Thứ tự</Label><Input id={`goal-pack-unit-order-${index}`} disabled={!editable} type="number" min={0} value={unit.order} onChange={(event) => updateUnit(index, { order: Number(event.target.value) })} /></div><div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-concept-key-${index}`} className="text-xs">Concept key (bắt buộc)</Label><Input id={`goal-pack-unit-concept-key-${index}`} disabled={!editable} required aria-describedby={`goal-pack-unit-concept-key-help-${index}`} value={unit.conceptKey} onChange={(event) => updateUnit(index, { conceptKey: event.target.value })} placeholder="http.retry" /><p id={`goal-pack-unit-concept-key-help-${index}`} className="text-[11px] text-muted-foreground">Dùng key ổn định, tối thiểu 2 ký tự để nối nội dung theo đúng chủ đề.</p></div></div></details>
            <div className="space-y-1.5"><Label className="text-xs">Nội dung chính</Label><Textarea disabled={!editable} value={unit.summary} onChange={(event) => updateUnit(index, { summary: event.target.value })} placeholder="Giải thích ý chính và điều người đọc sẽ hiểu." /></div>
            <div className="space-y-1.5"><Label className="text-xs">Cách hiểu cốt lõi</Label><Textarea disabled={!editable} value={unit.mentalModel} onChange={(event) => updateUnit(index, { mentalModel: event.target.value })} placeholder="Mô hình tư duy giúp người đọc hiểu chủ đề." /></div>
            <section className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3" aria-label={`Hướng dẫn học tập cho unit ${index + 1}`}>
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold">Hướng dẫn học tập</p><p className="mt-1 text-[11px] text-muted-foreground">Nội dung này được lưu cùng Unit. Để trống guide vẫn giữ nguyên mental model cũ.</p></div>{unit.studyGuide == null
                ? <Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => updateUnit(index, { studyGuide: { schemaVersion: 1, coreIdeas: [], deepStudyPrompts: [] } })}><Plus className="mr-1.5 size-3.5" />Tạo hướng dẫn</Button>
                : <Button type="button" variant="ghost" size="sm" disabled={!editable || Object.prototype.hasOwnProperty.call(unit.studyGuide, 'preservedRawValue')} onClick={() => updateUnit(index, { studyGuide: null })}>Xóa hướng dẫn</Button>}</div>
              {unit.studyGuide && <>
                {Object.prototype.hasOwnProperty.call(unit.studyGuide, 'preservedRawValue')
                  ? <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950" role="status">Guide có schema chưa hỗ trợ. Bản nháp sẽ giữ nguyên dữ liệu này; hãy xử lý bằng editor tương thích trước khi sửa guide.</p>
                  : <>
                    <ListField label="Ý chính cần nắm" value={unit.studyGuide.coreIdeas} onChange={(coreIdeas) => updateUnit(index, { studyGuide: { ...unit.studyGuide!, coreIdeas } })} disabled={!editable} placeholder="Mỗi dòng một ý chính được giải thích trong bài" />
                    <ListField label="Câu hỏi đào sâu" value={unit.studyGuide.deepStudyPrompts} onChange={(deepStudyPrompts) => updateUnit(index, { studyGuide: { ...unit.studyGuide!, deepStudyPrompts } })} disabled={!editable} placeholder="Mỗi dòng một câu hỏi giúp người học tự kiểm tra cách hiểu" />
                    <div className="space-y-1.5"><Label className="text-xs">Vì sao số câu practice phù hợp</Label><Textarea disabled={!editable} value={typeof unit.studyGuide.quizCountReason === 'string' ? unit.studyGuide.quizCountReason : ''} onChange={(event) => updateUnit(index, { studyGuide: { ...unit.studyGuide!, quizCountReason: event.target.value } })} placeholder="Giải thích khi bài có ít hơn 5 hoặc nhiều hơn 10 câu tự kiểm tra." /></div>
                  </>}
              </>}
            </section>
            <section className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3" aria-label={`Ví dụ có lời giải cho unit ${index + 1}`}>
              <div><p className="text-xs font-bold">Ví dụ có lời giải</p><p className="mt-1 text-[11px] text-muted-foreground">Nêu đầu vào, kết quả mong đợi và lý do để người học đối chiếu từng bước.</p></div>
              <div className="grid gap-3 md:grid-cols-2"><div className="space-y-1.5"><Label className="text-xs">Đầu vào</Label><Textarea disabled={!editable} value={unit.workedExample.input} onChange={(event) => updateUnit(index, { workedExample: { ...unit.workedExample, input: event.target.value } })} placeholder="Request, trạng thái hoặc đoạn code mẫu" /></div><div className="space-y-1.5"><Label className="text-xs">Kết quả mong đợi</Label><Textarea disabled={!editable} value={unit.workedExample.expectedOutput} onChange={(event) => updateUnit(index, { workedExample: { ...unit.workedExample, expectedOutput: event.target.value } })} placeholder="Output hoặc trạng thái đúng" /></div></div>
              <div className="space-y-1.5"><Label className="text-xs">Giải thích lời giải</Label><Textarea disabled={!editable} value={unit.workedExample.explanation} onChange={(event) => updateUnit(index, { workedExample: { ...unit.workedExample, explanation: event.target.value } })} placeholder="Giải thích vì sao kết quả đó đúng và giới hạn của nó." /></div>
            </section>
            <section className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3" aria-label={`Bài tự kiểm tra cho unit ${index + 1}`}>
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold">Bài tự kiểm tra xác định</p><p className="mt-1 text-[11px] text-muted-foreground">Đáp án và lời giải được giữ cùng revision để runtime chấm nhất quán.</p></div><Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => updateUnit(index, { practiceItems: [...unit.practiceItems, emptyPracticeItem(unit.practiceItems.length)] })}><Plus className="mr-1.5 size-3.5" /> Thêm bài</Button></div>
              {unit.practiceItems.map((item, itemIndex) => <div key={`practice-${itemIndex}`} className="space-y-3 border-t border-border/60 pt-3">
                <div className="grid gap-2 md:grid-cols-[0.7fr_1fr_auto]"><Input disabled={!editable} value={item.key} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, key: event.target.value.toUpperCase() } : candidate) })} aria-label="Practice key" placeholder="HTTP_STATUS_CHECK" /><Select disabled={!editable} value={item.type} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, type: event.target.value as FoundationPracticeItemForm['type'] } : candidate) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="MULTIPLE_CHOICE">Chọn đáp án</option><option value="TRUE_FALSE">Đúng / sai</option><option value="TEXT">Nhập kết quả</option></Select><Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => updateUnit(index, { practiceItems: unit.practiceItems.filter((_, candidateIndex) => candidateIndex !== itemIndex) })} aria-label="Xóa bài tự kiểm tra"><Trash2 className="size-4" /></Button></div>
                <Textarea disabled={!editable} value={item.prompt} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, prompt: event.target.value } : candidate) })} placeholder="Câu hỏi hoặc việc cần kiểm tra" />
                <Textarea disabled={!editable} value={item.stimulus} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, stimulus: event.target.value } : candidate) })} placeholder="Tình huống hoặc dữ liệu đầu vào (tuỳ chọn)" />
                {item.type === 'MULTIPLE_CHOICE' && <div className="space-y-1.5"><Label className="text-xs">Lựa chọn — mỗi dòng theo dạng A|Nội dung</Label><Textarea disabled={!editable} value={item.choicesText} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, choicesText: event.target.value } : candidate) })} placeholder={'A|Lựa chọn thứ nhất\nB|Lựa chọn thứ hai'} /></div>}
                <div className="grid gap-3 md:grid-cols-2"><div className="space-y-1.5"><Label className="text-xs">Đáp án đúng</Label><Input disabled={!editable} value={item.expectedAnswer} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, expectedAnswer: event.target.value } : candidate) })} placeholder={item.type === 'TRUE_FALSE' ? 'true hoặc false' : 'Key hoặc kết quả'} /></div><ListField label="Đáp án tương đương được chấp nhận" value={item.acceptedAnswers} onChange={(acceptedAnswers) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, acceptedAnswers } : candidate) })} disabled={!editable} placeholder="Mỗi dòng một đáp án chính xác tương đương" /></div>
                <div className="grid gap-3 md:grid-cols-2"><Textarea disabled={!editable} value={item.successFeedback} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, successFeedback: event.target.value } : candidate) })} placeholder="Phản hồi khi đúng" /><Textarea disabled={!editable} value={item.explanation} onChange={(event) => updateUnit(index, { practiceItems: unit.practiceItems.map((candidate, candidateIndex) => candidateIndex === itemIndex ? { ...candidate, explanation: event.target.value } : candidate) })} placeholder="Rationale cho đáp án đúng và vì sao các lựa chọn khác sai" /></div>
              </div>)}
              {unit.practiceItems.length === 0 && <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Chưa có practice. Foundation cần ít nhất một bài tự kiểm tra cho mỗi unit.</p>}
            </section>
            <div className="grid gap-3 md:grid-cols-2">
              <ListField label="Ví dụ" value={unit.examples} onChange={(examples) => updateUnit(index, { examples })} disabled={!editable} placeholder="Mỗi dòng một ví dụ" />
              <ListField label="Phản ví dụ" value={unit.counterexamples} onChange={(counterexamples) => updateUnit(index, { counterexamples })} disabled={!editable} placeholder="Mỗi dòng một trường hợp không áp dụng" />
              <ListField label="Hiểu lầm thường gặp" value={unit.misconceptions} onChange={(misconceptions) => updateUnit(index, { misconceptions })} disabled={!editable} placeholder="Mỗi dòng một hiểu lầm" />
              <ListField label="Đánh đổi" value={unit.tradeoffs} onChange={(tradeoffs) => updateUnit(index, { tradeoffs })} disabled={!editable} placeholder="Mỗi dòng một đánh đổi" />
              <ListField label="Cách tự kiểm tra" value={unit.verificationCues} onChange={(verificationCues) => updateUnit(index, { verificationCues })} disabled={!editable} placeholder="Mỗi dòng một câu hỏi/cách kiểm tra" />
              <div className="space-y-1.5"><Label className="text-xs">Nên học trước (tuỳ chọn)</Label>{prerequisiteOptions.length === 0 ? <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">Thêm Unit khác để tạo thứ tự học.</p> : <div className="grid gap-1 md:grid-cols-2">{prerequisiteOptions.map((candidate) => <label key={candidate.key} className="flex items-center gap-2 rounded-md border border-border/50 px-2 py-1.5 text-xs"><input type="checkbox" disabled={!editable} checked={unit.prerequisiteKeys.includes(candidate.key)} onChange={(event) => updateUnit(index, { prerequisiteKeys: event.target.checked ? [...unit.prerequisiteKeys, candidate.key] : unit.prerequisiteKeys.filter((key) => key !== candidate.key) })} /><span className="truncate">{candidate.title || 'Unit chưa đặt tên'}</span></label>)}</div>}</div>
            </div>
            <details className="rounded-lg border border-border/60 bg-background/35 p-3">
              <summary className="cursor-pointer text-xs font-semibold">{showContributionControls ? 'Assessment producer (không dùng cho contribution mới)' : 'Thêm bằng chứng học tập (tuỳ chọn)'}</summary>
              <p className="mt-2 text-[11px] text-muted-foreground">{showContributionControls
                ? 'Contribution Creator mới phải để trống claims và rubric trong Unit. Các field này chỉ còn để xem/chỉnh draft lịch sử; điền chúng sẽ chặn publish contribution. Đọc Unit không tự tạo mastery hoặc evidence.'
                : 'Chỉ khai báo outcome và assessment khi bạn muốn đo learner chứng minh điều gì. Đọc Unit không tự tạo mastery.'}</p>
              <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Assessment blueprint</p><Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => updateUnit(index, { rubric: [...unit.rubric, { criterion: '', evidence: '' }] })}><Plus className="mr-1 size-3" /> Rubric</Button></div>
              <ListField label="Claims" value={unit.assessmentClaims} onChange={(assessmentClaims) => updateUnit(index, { assessmentClaims })} disabled={!editable} placeholder="Mỗi dòng map với target claim" />
              {unit.rubric.map((item, rubricIndex) => <div key={`rubric-${rubricIndex}`} className="grid gap-2 md:grid-cols-[1fr_1.5fr_auto]"><Input disabled={!editable} value={item.criterion} onChange={(event) => updateUnit(index, { rubric: unit.rubric.map((rubricItem, itemIndex) => itemIndex === rubricIndex ? { ...rubricItem, criterion: event.target.value } : rubricItem) })} placeholder="Criterion" /><Input disabled={!editable} value={item.evidence} onChange={(event) => updateUnit(index, { rubric: unit.rubric.map((rubricItem, itemIndex) => itemIndex === rubricIndex ? { ...rubricItem, evidence: event.target.value } : rubricItem) })} placeholder="Evidence" /><Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => updateUnit(index, { rubric: unit.rubric.filter((_, itemIndex) => itemIndex !== rubricIndex) })} aria-label="Xóa rubric"><Trash2 className="size-4" /></Button></div>)}
              </div>
            </details>
            <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Nguồn cho Unit</p><Button type="button" variant="ghost" size="sm" className="text-slate-800 hover:text-slate-950" disabled={!editable} onClick={() => updateUnit(index, { sourceReferences: [...unit.sourceReferences, emptySourceReference()] })}><Plus className="mr-1 size-3" /> Thêm nguồn</Button></div>{value.sourceReferences.length > 0 && <div className="space-y-1"><p className="text-[11px] text-muted-foreground">Dùng nguồn chung cho Unit này</p><div className="flex flex-wrap gap-2">{value.sourceReferences.map((reference, referenceIndex) => <Button key={`source-picker-${referenceIndex}`} type="button" variant="outline" size="sm" disabled={!editable || unit.sourceReferences.some((item) => item.uri === reference.uri && item.version === reference.version)} onClick={() => updateUnit(index, { sourceReferences: [...unit.sourceReferences, sourceReference(reference)] })}>{reference.title}</Button>)}</div></div>}{unit.sourceReferences.map((reference, referenceIndex) => <SourceReferenceFields key={`unit-${index}-source-${referenceIndex}`} value={reference} disabled={!editable} onChange={(next) => updateUnit(index, { sourceReferences: unit.sourceReferences.map((item, itemIndex) => itemIndex === referenceIndex ? next : item) })} onRemove={() => updateUnit(index, { sourceReferences: unit.sourceReferences.filter((_, itemIndex) => itemIndex !== referenceIndex) })} />)}</div>
            <div className="grid gap-3 md:grid-cols-2"><div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-freshness-${index}`} className="text-xs">Nội dung được rà soát lúc</Label><Input id={`goal-pack-unit-freshness-${index}`} disabled={!editable} type="datetime-local" value={localDateTime(unit.freshnessAt)} onChange={(event) => updateUnit(index, { freshnessAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} /></div><div className="space-y-1.5"><Label htmlFor={`goal-pack-unit-estimated-minutes-${index}`} className="text-xs">Thời gian đọc ước tính (phút)</Label><Input id={`goal-pack-unit-estimated-minutes-${index}`} disabled={!editable} type="number" min={1} value={unit.estimatedMinutes} onChange={(event) => updateUnit(index, { estimatedMinutes: Number(event.target.value) })} /></div></div>
            {unit.courseId && <div className="space-y-1.5"><Label className="text-xs">Bài học Course (tuỳ chọn)</Label><Select disabled={!editable || !(selectedCourse?.publishedVersionLessons?.length)} value={unit.lessonVersionId} onChange={(event) => updateUnit(index, { lessonVersionId: event.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn lesson trong phiên bản đã ghim</option>{(selectedCourse?.publishedVersionLessons ?? []).map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title} · {lesson.stableLessonKey}</option>)}</Select></div>}
          </CardContent>
        </Card>
      ); })}
      {value.units.length === 0 && <p className="rounded-xl border border-dashed p-4 text-xs text-muted-foreground">Chưa có Unit. Thêm Unit để bắt đầu chia sẻ nội dung public.</p>}

      <details className="rounded-xl border border-border/60 bg-white/40 p-3">
        <summary className="cursor-pointer text-sm font-bold">Thêm outcome và bằng chứng đánh giá (tuỳ chọn)</summary>
        <p className="mt-2 text-xs text-muted-foreground">Dùng phần này khi bạn cam kết một kết quả học tập có thể kiểm tra. Bài viết public không cần Course, assessment hay producer.</p>
      <Card className="rounded-xl border-white/60 bg-white/40">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3"><CardTitle className="text-sm">Learning evidence mappings</CardTitle><Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => update({ requirements: [...value.requirements, emptyRequirement(value.requirements.length)] })}><Plus className="mr-1.5 size-3.5" /> Thêm outcome</Button></CardHeader>
        <CardContent className="space-y-4">
          {value.requirements.map((requirement, requirementIndex) => {
            const selectedUnit = value.units.find((unit) => requirement.unitKeys.includes(unit.key));
            const selectedCourse = selectedUnit ? courses.find((course) => course.id === selectedUnit.courseId) : undefined;
            const objectiveOptions = selectedUnit ? (assessmentReferences[selectedUnit.courseId] ?? []) : [];
            const outcomeOptions = selectedCourse?.completionPolicy?.outcomeMappings ?? [];
            return <div key={`requirement-${requirementIndex}`} className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-4">
              <div className="flex items-start justify-between gap-3"><p className="text-xs font-bold">Requirement {requirementIndex + 1}</p><Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => update({ requirements: value.requirements.filter((_, itemIndex) => itemIndex !== requirementIndex) })} aria-label="Xóa requirement"><Trash2 className="size-4" /></Button></div>
              <div className="grid gap-3 md:grid-cols-3"><div className="space-y-1.5"><Label className="text-xs">Claim key</Label><Input disabled={!editable} value={requirement.claimKey} onChange={(event) => updateRequirement(requirementIndex, { claimKey: event.target.value.toLowerCase() })} placeholder="reason-about-retries" /></div><div className="space-y-1.5"><Label className="text-xs">Unit map</Label><Select disabled={!editable} value={requirement.unitKeys[0] ?? ''} onChange={(event) => updateRequirement(requirementIndex, { unitKeys: event.target.value ? [event.target.value] : [], courseOutcome: '' })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn Unit</option>{value.units.map((unit) => <option key={unit.key} value={unit.key}>{unit.title || 'Unit chưa đặt tên'}</option>)}</Select></div>{outcomeOptions.length > 0 ? <div className="space-y-1.5"><Label className="text-xs">Course outcome</Label><Select disabled={!editable} value={requirement.courseOutcome} onChange={(event) => updateRequirement(requirementIndex, { courseOutcome: event.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn outcome đã publish</option>{outcomeOptions.map((mapping) => <option key={mapping.outcome} value={mapping.outcome}>{mapping.outcome}</option>)}</Select></div> : selectedUnit?.courseId && <div className="md:col-span-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950" role="status">{selectedCourse ? <>Course <strong>{selectedCourse.title}</strong> chưa có outcome được publish để map với claim này. <Link className="font-semibold underline underline-offset-2" href={`/creator/studio/courses/${selectedCourse.id}?step=5`}>Mở Course để bổ sung outcome</Link>.</> : <>Course liên kết không còn trong danh sách phiên bản đã publish. Hãy chọn Course đang hoạt động hoặc gỡ liên kết khỏi Unit trước khi xuất bản.</>}</div>}</div>
              <Textarea disabled={!editable} value={requirement.description} onChange={(event) => updateRequirement(requirementIndex, { description: event.target.value })} placeholder="Requirement này chứng minh learner đạt claim như thế nào?" />
              <div className="grid gap-3 md:grid-cols-2"><ListField label="Concept keys" value={requirement.conceptKeys} onChange={(conceptKeys) => updateRequirement(requirementIndex, { conceptKeys })} disabled={!editable} placeholder="Mỗi dòng một concept" /><ListField label="Skill keys" value={requirement.skillKeys} onChange={(skillKeys) => updateRequirement(requirementIndex, { skillKeys })} disabled={!editable} placeholder="Mỗi dòng một skill" /></div>
              <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Criteria</p><Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => updateRequirement(requirementIndex, { criteria: [...requirement.criteria, emptyCriterion(requirement.criteria.length)] })}><Plus className="mr-1 size-3" /> Thêm criterion</Button></div>
                {requirement.criteria.map((criterion, criterionIndex) => {
                  const selectedAssessment = objectiveOptions.find((reference) => reference.id === criterion.producerVersionId);
                  const practical = practicalReferences.find((reference) => reference.id === criterion.producerVersionId);
                  const options = criterion.source === 'OBJECTIVE' ? objectiveOptions.map((reference) => `${reference.title} · v${reference.versionNumber}`) : [];
                  const objectiveOptionIds = criterion.source === 'OBJECTIVE' ? objectiveOptions : [];
                  return <div key={`criterion-${criterionIndex}`} className="space-y-3 rounded-md border border-border/50 p-3"><div className="grid gap-2 md:grid-cols-[1fr_0.8fr_1.5fr_auto]"><Input disabled={!editable} value={criterion.key} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, key: event.target.value.toLowerCase() } : item) })} placeholder="objective-1" /><Select disabled={!editable} value={criterion.source} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, source: event.target.value as CriterionForm['source'], producerVersionId: '', itemKeys: [], rubricKeys: [], retrievalItemIds: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="OBJECTIVE">Objective</option><option value="PRACTICAL">Practical</option><option value="RETRIEVAL">Retrieval</option></Select>{criterion.source === 'OBJECTIVE' ? <Select disabled={!editable || objectiveOptionIds.length === 0} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, itemKeys: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">{options.length ? 'Chọn published assessment' : 'Chọn unit/course trước'}</option>{objectiveOptionIds.map((reference) => <option key={reference.id} value={reference.id}>{reference.title} · v{reference.versionNumber}</option>)}</Select> : criterion.source === 'PRACTICAL' ? <Select disabled={!editable} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, rubricKeys: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn practical definition</option>{practicalReferences.filter((reference) => reference.status === 'PUBLISHED' && (!reference.goalId || reference.goalId === value.goalId)).map((reference) => <option key={reference.id} value={reference.id}>{reference.title}</option>)}</Select> : <Select disabled={!editable} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, retrievalItemIds: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn delayed-recall definition</option>{retrievalDefinitions.filter((definition) => definition.status === 'PUBLISHED' && definition.purpose === 'DELAYED_RECALL').map((definition) => <option key={definition.id} value={definition.id}>{definition.key} · {definition.version}</option>)}</Select>}<Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => updateRequirement(requirementIndex, { criteria: requirement.criteria.filter((_, itemIndex) => itemIndex !== criterionIndex) })} aria-label="Xóa criterion"><Trash2 className="size-4" /></Button></div>
                    {criterion.source === 'OBJECTIVE' && <><p className="text-[11px] text-muted-foreground">Assessment options: {selectedAssessment ? selectedAssessment.items.length : 0} item</p><CheckboxList values={criterion.itemKeys} options={selectedAssessment?.items.map((item) => item.itemKey) ?? []} onChange={(itemKeys) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, itemKeys } : item) })} disabled={!editable} emptyLabel="Chọn published assessment để chọn item keys." /></>}
                    {criterion.source === 'PRACTICAL' && <CheckboxList values={criterion.rubricKeys} options={rubricKeys(practical?.rubric)} onChange={(rubricKeys) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, rubricKeys } : item) })} disabled={!editable} emptyLabel="Chọn published practical để chọn rubric keys." />}
                    {criterion.source === 'RETRIEVAL' && <p className="text-[11px] text-muted-foreground">Delayed recall definition được verify theo producer preflight; không expose answer key trong picker.</p>}
                  </div>;
                })}
              </div>
            </div>;
          })}
          {value.requirements.length === 0 && <p className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">Chưa có requirement. Mỗi target claim cần một requirement và ít nhất một criterion.</p>}
        </CardContent>
      </Card>
      </details>
    </div>
  );
}
