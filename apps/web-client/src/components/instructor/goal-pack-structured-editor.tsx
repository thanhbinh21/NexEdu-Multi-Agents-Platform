'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { CourseDto } from '@/app/actions/instructor/types';
import type {
  CreatorAssessmentReferenceDto,
  CreatorGoalPackDraftDto,
  CreatorGoalPackDraftInput,
  CreatorPracticalReferenceDto,
  CreatorRetrievalDefinitionDto,
} from '@/app/actions/instructor';

export type SourceReferenceForm = {
  title: string;
  uri: string;
  version: string;
  reviewedAt: string;
  locator?: string;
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
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
  prerequisiteKeys: string[];
  assessmentClaims: string[];
  rubric: RubricForm[];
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
};

type Props = {
  value: GoalPackEditorState;
  onChange: (value: GoalPackEditorState) => void;
  courses: CourseDto[];
  assessmentReferences: Record<string, CreatorAssessmentReferenceDto[]>;
  practicalReferences: CreatorPracticalReferenceDto[];
  retrievalDefinitions: CreatorRetrievalDefinitionDto[];
  editable: boolean;
};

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
  return {
    id: typeof record.id === 'string' ? record.id : undefined,
    key: typeof record.key === 'string' ? record.key : `UNIT_${index + 1}`,
    title: typeof record.title === 'string' ? record.title : '',
    order: typeof record.order === 'number' ? record.order : index,
    conceptKey: typeof record.conceptKey === 'string' ? record.conceptKey : '',
    summary: typeof record.summary === 'string' ? record.summary : '',
    mentalModel: typeof record.mentalModel === 'string' ? record.mentalModel : '',
    examples: strings(record.examples),
    counterexamples: strings(record.counterexamples),
    misconceptions: strings(record.misconceptions),
    tradeoffs: strings(record.tradeoffs),
    verificationCues: strings(record.verificationCues),
    prerequisiteKeys: strings(record.prerequisiteKeys),
    assessmentClaims: strings(blueprint.claims),
    rubric: Array.isArray(blueprint.rubric) ? blueprint.rubric.map((item) => rubric(item)) : [],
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

export function draftToEditorState(draft?: CreatorGoalPackDraftDto | null): GoalPackEditorState {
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
    examples: cleanArray(value.examples),
    counterexamples: cleanArray(value.counterexamples),
    misconceptions: cleanArray(value.misconceptions),
    tradeoffs: cleanArray(value.tradeoffs),
    verificationCues: cleanArray(value.verificationCues),
    prerequisiteKeys: cleanArray(value.prerequisiteKeys),
    assessmentBlueprint: { claims: cleanArray(value.assessmentClaims), rubric: value.rubric.map((item) => ({ criterion: item.criterion.trim(), evidence: item.evidence.trim() })) },
    sourceReferences: value.sourceReferences.map(sourceReferenceInput),
    freshnessAt: isoDateTime(value.freshnessAt),
    estimatedMinutes: value.estimatedMinutes,
    courseId: value.courseId,
    courseVersionId: value.courseVersionId,
    lessonVersionId: value.lessonVersionId.trim() || null,
  };
}

export function editorStateToInput(value: GoalPackEditorState): CreatorGoalPackDraftInput {
  return {
    key: value.key.trim().toUpperCase(),
    title: value.title.trim(),
    description: value.description.trim() || null,
    goalId: value.goalId,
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
    examples: [],
    counterexamples: [],
    misconceptions: [],
    tradeoffs: [],
    verificationCues: [],
    prerequisiteKeys: [],
    assessmentClaims: [],
    rubric: [],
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

function ListField({ label, value, onChange, disabled, placeholder }: { label: string; value: string[]; onChange: (value: string[]) => void; disabled: boolean; placeholder: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Textarea disabled={disabled} value={value.join('\n')} onChange={(event) => onChange(event.target.value.split('\n'))} placeholder={placeholder} className="min-h-20 text-xs" />
    </div>
  );
}

function SourceReferenceFields({ value, onChange, onRemove, disabled }: { value: SourceReferenceForm; onChange: (value: SourceReferenceForm) => void; onRemove?: () => void; disabled: boolean }) {
  return (
    <div className="grid gap-2 rounded-lg border border-border/60 bg-background/50 p-3 md:grid-cols-[1fr_1.4fr_0.7fr_0.9fr_auto]">
      <Input disabled={disabled} value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="Tên nguồn" aria-label="Tên nguồn" />
      <Input disabled={disabled} value={value.uri} onChange={(event) => onChange({ ...value, uri: event.target.value })} placeholder="https://..." aria-label="URI nguồn" />
      <Input disabled={disabled} value={value.version} onChange={(event) => onChange({ ...value, version: event.target.value })} placeholder="Version" aria-label="Version nguồn" />
      <Input disabled={disabled} type="datetime-local" value={localDateTime(value.reviewedAt)} onChange={(event) => onChange({ ...value, reviewedAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} aria-label="Ngày review nguồn" />
      {onRemove && <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={onRemove} aria-label="Xóa source reference"><Trash2 className="size-4" /></Button>}
    </div>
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

export function GoalPackStructuredEditor({ value, onChange, courses, assessmentReferences, practicalReferences, retrievalDefinitions, editable }: Props) {
  const update = (patch: Partial<GoalPackEditorState>) => onChange({ ...value, ...patch });
  const publishedCourses = courses.filter((course) => course.activeVersionId);

  const updateUnit = (index: number, patch: Partial<UnitForm>) => update({ units: value.units.map((unit, itemIndex) => itemIndex === index ? { ...unit, ...patch } : unit) });
  const updateRequirement = (index: number, patch: Partial<RequirementForm>) => update({ requirements: value.requirements.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });

  return (
    <div className="space-y-5 border-t border-border/60 pt-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold">Structured content</h2>
          <p className="text-xs text-muted-foreground">Mỗi unit phải gắn với published course version và source reference có version.</p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => update({ units: [...value.units, emptyUnit(value.units.length)] })}><Plus className="mr-1.5 size-3.5" /> Thêm unit</Button>
      </div>

      <Card className="rounded-xl border-white/60 bg-white/40">
        <CardHeader className="pb-3"><CardTitle className="text-sm">Pack source references</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {value.sourceReferences.map((reference, index) => <SourceReferenceFields key={`pack-source-${index}`} value={reference} disabled={!editable} onChange={(next) => update({ sourceReferences: value.sourceReferences.map((item, itemIndex) => itemIndex === index ? next : item) })} onRemove={() => update({ sourceReferences: value.sourceReferences.filter((_, itemIndex) => itemIndex !== index) })} />)}
          <Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => update({ sourceReferences: [...value.sourceReferences, emptySourceReference()] })}><Plus className="mr-1.5 size-3.5" /> Thêm nguồn</Button>
        </CardContent>
      </Card>

      {value.units.map((unit, index) => (
        <Card key={`unit-${index}`} className="rounded-xl border-primary/15 bg-white/45">
          <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
            <CardTitle className="text-sm">Unit {index + 1}</CardTitle>
            <Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => update({ units: value.units.filter((_, itemIndex) => itemIndex !== index) })} aria-label={`Xóa unit ${index + 1}`}><Trash2 className="size-4" /></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-[1fr_1.6fr_0.5fr_1fr]">
              <div className="space-y-1.5"><Label className="text-xs">Key</Label><Input disabled={!editable} value={unit.key} onChange={(event) => updateUnit(index, { key: event.target.value.toUpperCase() })} placeholder="RETRY_BOUNDARY" /></div>
              <div className="space-y-1.5"><Label className="text-xs">Title</Label><Input disabled={!editable} value={unit.title} onChange={(event) => updateUnit(index, { title: event.target.value })} placeholder="Idempotency boundary" /></div>
              <div className="space-y-1.5"><Label className="text-xs">Order</Label><Input disabled={!editable} type="number" min={0} value={unit.order} onChange={(event) => updateUnit(index, { order: Number(event.target.value) })} /></div>
              <div className="space-y-1.5"><Label className="text-xs">Concept key</Label><Input disabled={!editable} value={unit.conceptKey} onChange={(event) => updateUnit(index, { conceptKey: event.target.value })} placeholder="idempotency" /></div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5"><Label className="text-xs">Course published</Label><select disabled={!editable} value={unit.courseId} onChange={(event) => { const nextCourseId = event.target.value; const course = publishedCourses.find((item) => item.id === nextCourseId); update({ units: value.units.map((item, itemIndex) => itemIndex === index ? { ...item, courseId: nextCourseId, courseVersionId: course?.activeVersionId ?? '', lessonVersionId: '' } : item), requirements: value.requirements.map((requirement) => requirement.unitKeys.includes(unit.key) ? { ...requirement, courseOutcome: '' } : requirement) }); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn course</option>{publishedCourses.map((course) => <option key={course.id} value={course.id}>{course.title} · v{course.activeVersionNumber ?? '?'}</option>)}</select></div>
              <div className="space-y-1.5"><Label className="text-xs">Course version</Label><Input disabled value={unit.courseVersionId} placeholder="Tự động lấy active published version" /></div>
            </div>
            <div className="space-y-1.5"><Label className="text-xs">Summary</Label><Textarea disabled={!editable} value={unit.summary} onChange={(event) => updateUnit(index, { summary: event.target.value })} placeholder="Tóm tắt unit tối thiểu 20 ký tự." /></div>
            <div className="space-y-1.5"><Label className="text-xs">Mental model</Label><Textarea disabled={!editable} value={unit.mentalModel} onChange={(event) => updateUnit(index, { mentalModel: event.target.value })} placeholder="Mô hình tư duy learner cần hình thành." /></div>
            <div className="grid gap-3 md:grid-cols-2">
              <ListField label="Examples" value={unit.examples} onChange={(examples) => updateUnit(index, { examples })} disabled={!editable} placeholder="Mỗi dòng một example" />
              <ListField label="Counterexamples" value={unit.counterexamples} onChange={(counterexamples) => updateUnit(index, { counterexamples })} disabled={!editable} placeholder="Mỗi dòng một counterexample" />
              <ListField label="Misconceptions" value={unit.misconceptions} onChange={(misconceptions) => updateUnit(index, { misconceptions })} disabled={!editable} placeholder="Mỗi dòng một misconception" />
              <ListField label="Tradeoffs" value={unit.tradeoffs} onChange={(tradeoffs) => updateUnit(index, { tradeoffs })} disabled={!editable} placeholder="Mỗi dòng một tradeoff" />
              <ListField label="Verification cues" value={unit.verificationCues} onChange={(verificationCues) => updateUnit(index, { verificationCues })} disabled={!editable} placeholder="Mỗi dòng một cue" />
              <ListField label="Prerequisite keys" value={unit.prerequisiteKeys} onChange={(prerequisiteKeys) => updateUnit(index, { prerequisiteKeys })} disabled={!editable} placeholder="Mỗi dòng một prerequisite key" />
            </div>
            <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3">
              <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Assessment blueprint</p><Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => updateUnit(index, { rubric: [...unit.rubric, { criterion: '', evidence: '' }] })}><Plus className="mr-1 size-3" /> Rubric</Button></div>
              <ListField label="Claims" value={unit.assessmentClaims} onChange={(assessmentClaims) => updateUnit(index, { assessmentClaims })} disabled={!editable} placeholder="Mỗi dòng map với target claim" />
              {unit.rubric.map((item, rubricIndex) => <div key={`rubric-${rubricIndex}`} className="grid gap-2 md:grid-cols-[1fr_1.5fr_auto]"><Input disabled={!editable} value={item.criterion} onChange={(event) => updateUnit(index, { rubric: unit.rubric.map((rubricItem, itemIndex) => itemIndex === rubricIndex ? { ...rubricItem, criterion: event.target.value } : rubricItem) })} placeholder="Criterion" /><Input disabled={!editable} value={item.evidence} onChange={(event) => updateUnit(index, { rubric: unit.rubric.map((rubricItem, itemIndex) => itemIndex === rubricIndex ? { ...rubricItem, evidence: event.target.value } : rubricItem) })} placeholder="Evidence" /><Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => updateUnit(index, { rubric: unit.rubric.filter((_, itemIndex) => itemIndex !== rubricIndex) })} aria-label="Xóa rubric"><Trash2 className="size-4" /></Button></div>)}
            </div>
            <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Unit source references</p><Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => updateUnit(index, { sourceReferences: [...unit.sourceReferences, emptySourceReference()] })}><Plus className="mr-1 size-3" /> Thêm nguồn</Button></div>{unit.sourceReferences.map((reference, referenceIndex) => <SourceReferenceFields key={`unit-${index}-source-${referenceIndex}`} value={reference} disabled={!editable} onChange={(next) => updateUnit(index, { sourceReferences: unit.sourceReferences.map((item, itemIndex) => itemIndex === referenceIndex ? next : item) })} onRemove={() => updateUnit(index, { sourceReferences: unit.sourceReferences.filter((_, itemIndex) => itemIndex !== referenceIndex) })} />)}</div>
            <div className="grid gap-3 md:grid-cols-3"><div className="space-y-1.5"><Label className="text-xs">Freshness at</Label><Input disabled={!editable} type="datetime-local" value={localDateTime(unit.freshnessAt)} onChange={(event) => updateUnit(index, { freshnessAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} /></div><div className="space-y-1.5"><Label className="text-xs">Estimated minutes</Label><Input disabled={!editable} type="number" min={1} value={unit.estimatedMinutes} onChange={(event) => updateUnit(index, { estimatedMinutes: Number(event.target.value) })} /></div><div className="space-y-1.5"><Label className="text-xs">Course lesson</Label><select disabled={!editable || !(courses.find((course) => course.id === unit.courseId)?.publishedVersionLessons?.length)} value={unit.lessonVersionId} onChange={(event) => updateUnit(index, { lessonVersionId: event.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn lesson trong pinned version</option>{(courses.find((course) => course.id === unit.courseId)?.publishedVersionLessons ?? []).map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title} · {lesson.stableLessonKey}</option>)}</select></div></div>
          </CardContent>
        </Card>
      ))}
      {value.units.length === 0 && <p className="rounded-xl border border-dashed p-4 text-xs text-muted-foreground">Chưa có unit. Thêm unit để bắt đầu map content với published course.</p>}

      <Card className="rounded-xl border-white/60 bg-white/40">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3"><CardTitle className="text-sm">Requirements & producer references</CardTitle><Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => update({ requirements: [...value.requirements, emptyRequirement(value.requirements.length)] })}><Plus className="mr-1.5 size-3.5" /> Thêm requirement</Button></CardHeader>
        <CardContent className="space-y-4">
          {value.requirements.map((requirement, requirementIndex) => {
            const selectedUnit = value.units.find((unit) => requirement.unitKeys.includes(unit.key));
            const selectedCourse = selectedUnit ? courses.find((course) => course.id === selectedUnit.courseId) : undefined;
            const objectiveOptions = selectedUnit ? (assessmentReferences[selectedUnit.courseId] ?? []) : [];
            const outcomeOptions = selectedCourse?.completionPolicy?.outcomeMappings ?? [];
            return <div key={`requirement-${requirementIndex}`} className="space-y-3 rounded-xl border border-border/60 bg-background/40 p-4">
              <div className="flex items-start justify-between gap-3"><p className="text-xs font-bold">Requirement {requirementIndex + 1}</p><Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => update({ requirements: value.requirements.filter((_, itemIndex) => itemIndex !== requirementIndex) })} aria-label="Xóa requirement"><Trash2 className="size-4" /></Button></div>
              <div className="grid gap-3 md:grid-cols-3"><div className="space-y-1.5"><Label className="text-xs">Claim key</Label><Input disabled={!editable} value={requirement.claimKey} onChange={(event) => updateRequirement(requirementIndex, { claimKey: event.target.value.toLowerCase() })} placeholder="reason-about-retries" /></div><div className="space-y-1.5"><Label className="text-xs">Unit map</Label><select disabled={!editable} value={requirement.unitKeys[0] ?? ''} onChange={(event) => updateRequirement(requirementIndex, { unitKeys: event.target.value ? [event.target.value] : [], courseOutcome: '' })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn unit</option>{value.units.map((unit) => <option key={unit.key} value={unit.key}>{unit.key} · {unit.title || 'chưa đặt tên'}</option>)}</select></div><div className="space-y-1.5"><Label className="text-xs">Course outcome</Label><select disabled={!editable || outcomeOptions.length === 0} value={requirement.courseOutcome} onChange={(event) => updateRequirement(requirementIndex, { courseOutcome: event.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">{outcomeOptions.length ? 'Chọn outcome đã publish' : 'Chọn unit/course trước'}</option>{outcomeOptions.map((mapping) => <option key={mapping.outcome} value={mapping.outcome}>{mapping.outcome}</option>)}</select></div></div>
              <Textarea disabled={!editable} value={requirement.description} onChange={(event) => updateRequirement(requirementIndex, { description: event.target.value })} placeholder="Requirement này chứng minh learner đạt claim như thế nào?" />
              <div className="grid gap-3 md:grid-cols-2"><ListField label="Concept keys" value={requirement.conceptKeys} onChange={(conceptKeys) => updateRequirement(requirementIndex, { conceptKeys })} disabled={!editable} placeholder="Mỗi dòng một concept" /><ListField label="Skill keys" value={requirement.skillKeys} onChange={(skillKeys) => updateRequirement(requirementIndex, { skillKeys })} disabled={!editable} placeholder="Mỗi dòng một skill" /></div>
              <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-bold">Criteria</p><Button type="button" variant="ghost" size="sm" disabled={!editable} onClick={() => updateRequirement(requirementIndex, { criteria: [...requirement.criteria, emptyCriterion(requirement.criteria.length)] })}><Plus className="mr-1 size-3" /> Thêm criterion</Button></div>
                {requirement.criteria.map((criterion, criterionIndex) => {
                  const selectedAssessment = objectiveOptions.find((reference) => reference.id === criterion.producerVersionId);
                  const practical = practicalReferences.find((reference) => reference.id === criterion.producerVersionId);
                  const options = criterion.source === 'OBJECTIVE' ? objectiveOptions.map((reference) => `${reference.title} · v${reference.versionNumber}`) : [];
                  const objectiveOptionIds = criterion.source === 'OBJECTIVE' ? objectiveOptions : [];
                  return <div key={`criterion-${criterionIndex}`} className="space-y-3 rounded-md border border-border/50 p-3"><div className="grid gap-2 md:grid-cols-[1fr_0.8fr_1.5fr_auto]"><Input disabled={!editable} value={criterion.key} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, key: event.target.value.toLowerCase() } : item) })} placeholder="objective-1" /><select disabled={!editable} value={criterion.source} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, source: event.target.value as CriterionForm['source'], producerVersionId: '', itemKeys: [], rubricKeys: [], retrievalItemIds: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="OBJECTIVE">Objective</option><option value="PRACTICAL">Practical</option><option value="RETRIEVAL">Retrieval</option></select>{criterion.source === 'OBJECTIVE' ? <select disabled={!editable || objectiveOptionIds.length === 0} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, itemKeys: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">{options.length ? 'Chọn published assessment' : 'Chọn unit/course trước'}</option>{objectiveOptionIds.map((reference) => <option key={reference.id} value={reference.id}>{reference.title} · v{reference.versionNumber}</option>)}</select> : criterion.source === 'PRACTICAL' ? <select disabled={!editable} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, rubricKeys: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn practical definition</option>{practicalReferences.filter((reference) => reference.status === 'PUBLISHED' && (!reference.goalId || reference.goalId === value.goalId)).map((reference) => <option key={reference.id} value={reference.id}>{reference.title}</option>)}</select> : <select disabled={!editable} value={criterion.producerVersionId} onChange={(event) => updateRequirement(requirementIndex, { criteria: requirement.criteria.map((item, itemIndex) => itemIndex === criterionIndex ? { ...item, producerVersionId: event.target.value, retrievalItemIds: [] } : item) })} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="">Chọn delayed-recall definition</option>{retrievalDefinitions.filter((definition) => definition.status === 'PUBLISHED' && definition.purpose === 'DELAYED_RECALL').map((definition) => <option key={definition.id} value={definition.id}>{definition.key} · {definition.version}</option>)}</select>}<Button type="button" variant="ghost" size="icon" disabled={!editable} onClick={() => updateRequirement(requirementIndex, { criteria: requirement.criteria.filter((_, itemIndex) => itemIndex !== criterionIndex) })} aria-label="Xóa criterion"><Trash2 className="size-4" /></Button></div>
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
    </div>
  );
}
