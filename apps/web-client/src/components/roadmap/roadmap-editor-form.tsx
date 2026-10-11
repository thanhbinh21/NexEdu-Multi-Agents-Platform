'use client';

import { Button } from '@/components/ui/button';
import { useState, type ReactNode } from 'react';
import type { RoadmapDataset } from '@lms/types';

type FieldProps = {
  name: string;
  value: unknown;
  path: string[];
  dataset: RoadmapDataset;
  onChange: (value: unknown) => void;
  depth?: number;
};

type Choice = { value: string; label: string };

function EditorArrayRow({label,children}:{label:string;children:ReactNode}) {
  const [open,setOpen]=useState(false);
  return <details className="min-w-0 rounded-md bg-muted/30 p-3" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium break-words">{label}</summary>
    {open&&<div className="mt-3 grid min-w-0 gap-3">{children}</div>}
  </details>;
}

const objectArrayFields = new Set([
  'outcomes', 'coreIdeas', 'examples', 'reviewQuestions', 'practice', 'learningReferences',
  'groups', 'choiceSets', 'candidates', 'branches', 'placements', 'relations', 'links',
  'requirements', 'mappings', 'benchmarks', 'itemResourceMappings',
]);
const metadataFields = new Set(['editorId']);
const enumOptions: Record<string, string[]> = {
  importance: ['REQUIRED', 'RECOMMENDED', 'OPTIONAL'],
  type: ['PREREQUISITE', 'RECOMMENDED_BEFORE'],
  category: ['ROADMAP_SH', 'CURRICULUM', 'OFFICIAL'],
  derivation: ['BOOTSTRAP_PARAPHRASE', 'NEXEDU_AUTHORED'],
  access: ['FREE', 'PREMIUM'],
  origin: ['EXTERNAL', 'PLATFORM', 'CREATOR'],
  reviewStatus: ['PENDING', 'REVIEWED', 'REJECTED'],
};

function labelFor(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, letter => letter.toLocaleUpperCase());
}

function draftId(prefix: string): string {
  return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
}

function atPath(root: unknown, path: string[]): unknown {
  return path.reduce<unknown>((value, part) => {
    if (Array.isArray(value)) return value[Number(part)];
    if (typeof value === 'object' && value !== null) return (value as Record<string, unknown>)[part];
    return undefined;
  }, root);
}

function currentRoadmap(dataset: RoadmapDataset, path: string[]) {
  if (path[0] !== 'roadmaps') return undefined;
  const index = Number(path[1]);
  return Number.isInteger(index) ? dataset.roadmaps[index] : undefined;
}

function scopeOutcomesForCoverage(dataset: RoadmapDataset, path: string[]) {
  const branchIndex = path.indexOf('branches');
  if (branchIndex >= 0) {
    const branch = atPath(dataset, path.slice(0, branchIndex + 2)) as { scope?: { outcomes?: Array<{ id: string; description: string }> } } | undefined;
    return branch?.scope?.outcomes ?? [];
  }
  return currentRoadmap(dataset, path)?.scope.outcomes ?? [];
}

function currentItem(dataset: RoadmapDataset, itemId: string) { return dataset.items.find(item=>item.id===itemId); }
export function selectRoadmapItem(dataset: RoadmapDataset, row: Record<string, unknown>, itemId:string):Record<string,unknown> { return {...row,itemId}; }

function referenceChoices(name: string, path: string[], dataset: RoadmapDataset): Choice[] | null {
  const roadmap = currentRoadmap(dataset, path);
  if (name === 'kind') {
    if (path.includes('premiumSelector')) return ['SECTION', 'LESSON', 'RESOURCE'].map(value => ({ value, label: value }));
    if (path.includes('resources')) return ['ARTICLE', 'VIDEO', 'TUTORIAL', 'DOCUMENTATION', 'COURSE'].map(value => ({ value, label: value }));
    if (path.includes('candidates')) return ['ITEM', 'BRANCH'].map(value => ({ value, label: value }));
    if (path.includes('links')) return [{ value: 'FURTHER_LEARNING', label: 'FURTHER_LEARNING' }];
    return ['ROLE_BASED', 'SKILL_BASED'].map(value => ({ value, label: value }));
  }
  if (name === 'status') {
    if (path.includes('coverageManifest')) return ['ACCEPTED', 'PARTIAL', 'MISSING', 'OUT_OF_SCOPE'].map(value => ({ value, label: value }));
    if (path.includes('itemResourceMappings')) return ['PENDING', 'REVIEWED', 'REJECTED'].map(value => ({ value, label: value }));
    return ['DRAFT', 'PREVIEW', 'SUPPORTED', 'RETIRED'].map(value => ({ value, label: value }));
  }
  if (name === 'outcomeId') { const parent=atPath(dataset,path.slice(0,-1)) as {itemId?:string}; return (currentItem(dataset,parent?.itemId ?? '')?.content.outcomes ?? []).map(o=>({value:o.id,label:o.description})); }
  if (name === 'itemId') return dataset.items.map(item => ({ value: item.id, label: `${currentItem(dataset, item.id)?.title || item.id} · ${item.id}` }));

  if (name === 'resourceId') return dataset.resources.map(resource => ({ value: resource.id, label: `${resource.title || resource.id} · ${resource.id}` }));
  if (name === 'sourceId') return dataset.sources.map(source => ({ value: source.id, label: `${source.title || source.id} · ${source.id}` }));
  if (name === 'groupId') return (roadmap?.groups ?? []).map(group => ({ value: group.id, label: `${group.title || group.id} · ${group.id}` }));
  if (name === 'branchId') return (roadmap?.branches ?? []).map(branch => ({ value: branch.id, label: `${branch.title || branch.id} · ${branch.id}` }));
  if (name === 'choiceSetId') return (roadmap?.choiceSets ?? []).map(choice => ({ value: choice.id, label: `${choice.title || choice.id} · ${choice.id}` }));
  if (name === 'candidateId') {
    const row = atPath(dataset, path.slice(0, -1)) as Record<string, unknown> | undefined;
    const choiceSet = roadmap?.choiceSets.find(choice => choice.id === row?.choiceSetId);
    return (choiceSet?.candidates ?? []).map(candidate => ({ value: candidate.id, label: `${candidate.id} · ${candidate.kind}` }));
  }
  if (name === 'fromPlacementId' || name === 'toPlacementId') return (roadmap?.placements ?? []).map(placement => ({ value: placement.id, label: `${placement.id} · ${placement.itemId}` }));
  if (name === 'targetRoadmapId') return dataset.roadmaps.filter(value => value.id !== roadmap?.id).map(value => ({ value: value.id, label: `${value.title || value.id} · ${value.id}` }));
  if (name === 'type') return enumOptions.type.map(value => ({ value, label: value }));
  if (name === 'importance') return enumOptions.importance.map(value => ({ value, label: value }));
  if (name === 'category') return enumOptions.category.map(value => ({ value, label: value }));
  if (name === 'derivation') return enumOptions.derivation.map(value => ({ value, label: value }));
  if (name === 'access') return enumOptions.access.map(value => ({ value, label: value }));
  if (name === 'origin') return enumOptions.origin.map(value => ({ value, label: value }));
  if (name === 'reviewStatus') return enumOptions.reviewStatus.map(value => ({ value, label: value }));
  return null;
}

function createRow(name: string, path: string[], dataset: RoadmapDataset): unknown {
  const roadmap = currentRoadmap(dataset, path);
  const firstItemId = dataset.items[0]?.id ?? '';
  if (name === 'outcomes' && path.includes('coverageManifest')) return { id: draftId('coverage-outcome'), description: '', scopeOutcomeIds: [], status: 'MISSING', mappings: [] };
  if (name === 'outcomes') return { id: draftId('outcome'), description: '' };
  if (name === 'coreIdeas') return { id: draftId('idea'), title: '', explanation: '', sourceIds: [], outcomeIds: [] };
  if (name === 'examples') return { title: '', explanation: '' };
  if (name === 'reviewQuestions') return { id: draftId('question'), prompt: '', answer: '', explanation: '', coreIdeaIds: [] };
  if (name === 'practice') return { id: draftId('practice'), title: '', instructions: '', sourceIds: [] };
  if (name === 'learningReferences') return { sourceId: '', supports: '', coreIdeaIds: [] };
  if (name === 'groups') return { id: draftId('group'), title: '', order: roadmap?.groups.length ?? 0 };
  if (name === 'choiceSets') return { id: draftId('choice'), title: '', required: true, candidates: [] };
  if (name === 'candidates') return { id: draftId('candidate'), kind: 'ITEM', itemId: firstItemId};
  if (name === 'branches') return { id: draftId('branch'), title: '', choiceSetId: roadmap?.choiceSets[0]?.id ?? '', status: 'PREVIEW', scope: { audience: '', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, coverageManifest: { requirements: [], benchmarks: [] } };
  if (name === 'placements') return { id: draftId('placement'), itemId: firstItemId, groupId: roadmap?.groups[0]?.id ?? '', order: roadmap?.placements.length ?? 0, importance: 'REQUIRED', context: '' };
  if (name === 'relations') {
    const first = roadmap?.placements[0]?.id ?? '';
    const second = roadmap?.placements[1]?.id ?? first;
    return { id: draftId('relation'), type: 'PREREQUISITE', fromPlacementId: first, toPlacementId: second, reason: '' };
  }
  if (name === 'links') return { id: draftId('link'), targetRoadmapId: dataset.roadmaps.find(value => value.id !== roadmap?.id)?.id ?? '', kind: 'FURTHER_LEARNING', reason: '' };
  if (name === 'requirements') return { id: draftId('requirement'), topic: '', importance: 'REQUIRED', status: 'MISSING', outcomes: [] };
  if (name === 'mappings') return { itemId: firstItemId, outcomeId: currentItem(dataset,firstItemId)?.content.outcomes[0]?.id ?? '', coreIdeaIds: [], resourceIds: [] };
  if (name === 'benchmarks') return { category: 'OFFICIAL', title: '', publisher: '', url: '', version: '', accessedAt: new Date().toISOString().slice(0, 10), useBasis: '' };
  if (name === 'itemResourceMappings') return { itemId: firstItemId, resourceId: dataset.resources[0]?.id ?? '', supports: '', outcomeIds: [], status: 'PENDING' };
  return { id: draftId(name.replace(/s$/, '') || 'row') };
}

function referencedItem(dataset: RoadmapDataset,path:string[]) {
  const index=path.indexOf('items');
  if(index>=0) return atPath(dataset,path.slice(0,index+2)) as RoadmapDataset['items'][number]|undefined;
  const parent=atPath(dataset,path.slice(0,-1)) as {itemId?:string}|undefined;
  return dataset.items.find(item=>item.id===parent?.itemId);
}

function referencesFor(name: string, path: string[], dataset: RoadmapDataset): Choice[] {
  if (name === 'sourceIds') return dataset.sources.map(source => ({ value: source.id, label: `${source.title} · ${source.id}` }));
  if (name === 'resourceIds') return dataset.resources.map(resource => ({ value: resource.id, label: `${resource.title} · ${resource.id}` }));
  if (name === 'coreIdeaIds') {
    const item = referencedItem(dataset, path);
    return item?.content.coreIdeas.map(idea => ({ value: idea.id, label: `${idea.title} · ${idea.id}` })) ?? [];
  }
  if (name === 'scopeOutcomeIds') return scopeOutcomesForCoverage(dataset, path).map(outcome => ({ value: outcome.id, label: `${outcome.description} · ${outcome.id}` }));
  if (name === 'outcomeIds') return (referencedItem(dataset, path)?.content.outcomes ?? []).map(outcome => ({ value: outcome.id, label: `${outcome.description} · ${outcome.id}` }));
  return [];
}

function Field({ name, value, path, dataset, onChange, depth = 0 }: FieldProps) {
  const label = labelFor(name);
  if (metadataFields.has(name)) return null;

  if (Array.isArray(value)) {
    const primitive = value.every(item => typeof item === 'string') && !objectArrayFields.has(path.at(-1) ?? name);
    if (primitive) {
      const references = referencesFor(name, path, dataset);
      const currentValues = value as string[];
      const options = [
        ...references,
        ...currentValues.filter(current => !references.some(reference => reference.value === current)).map(current => ({ value: current, label: `${current} · ID không còn trong dataset` })),
      ];
      if (['sourceIds', 'resourceIds', 'coreIdeaIds', 'scopeOutcomeIds', 'outcomeIds'].includes(name)) return <label className="grid gap-1.5 text-sm font-medium">
        <span>{label}</span>
        <select multiple disabled={options.length === 0} className="min-h-28 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60" value={currentValues} onChange={event => onChange(Array.from(event.currentTarget.selectedOptions, option => option.value))} aria-label={label}>
          {options.map(reference => <option key={reference.value} value={reference.value}>{reference.label}</option>)}
        </select>
        <span className="text-xs font-normal text-muted-foreground">{options.length ? 'Chọn một hoặc nhiều giá trị đã có.' : 'Chưa có ID để chọn; hãy tạo bản ghi nguồn tương ứng trước.'}</span>
      </label>;
      return <label className="grid gap-1.5 text-sm font-medium">
        <span>{label}</span>
        <textarea className="min-h-20 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={value.join('\n')} onChange={event => onChange(event.target.value.split('\n').map(line => line.trim()).filter(Boolean))} aria-label={label} />
        <span className="text-xs font-normal text-muted-foreground">Mỗi dòng là một giá trị.{references.length ? ` ID hiện có: ${references.map(reference => reference.value).join(', ')}` : ''}</span>
      </label>;
    }
    return <fieldset className="grid gap-3 rounded-lg border border-border/70 p-3">
      <legend className="px-1 text-sm font-semibold">{label} ({value.length})</legend>
      {value.map((row, index) => {
        const rowName = typeof row === 'object' && row !== null ? String((row as Record<string, unknown>).title ?? (row as Record<string, unknown>).id ?? `${label} ${index + 1}`) : `${label} ${index + 1}`;
        return <EditorArrayRow key={`${path.join('.')}-${index}`} label={rowName}>
            <Field name={`${path.at(-1)} ${index + 1}`} value={row} path={[...path, String(index)]} dataset={dataset} onChange={next => onChange(value.map((item, position) => position === index ? next : item))} depth={depth + 1} />
            <Button type="button" variant="ghost" size="sm" className="justify-self-start text-destructive" onClick={() => onChange(value.filter((_, position) => position !== index))}>Xóa mục</Button>
        </EditorArrayRow>;
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => onChange([...value, createRow(path.at(-1) ?? name, path, dataset)])}>Thêm {label.toLocaleLowerCase()}</Button>
    </fieldset>;
  }

  if (typeof value === 'object' && value !== null) {
    const row = value as Record<string, unknown>;
    const isPlacement = path.includes('placements') && 'itemId' in row && 'groupId' in row;
    const addOptional = (key: 'branchId' | 'choiceMembership') => {
      onChange(key === 'branchId' ? { ...row, branchId: '' } : { ...row, choiceMembership: { choiceSetId: '', candidateId: '' } });
    };
    const removeOptional = (key: 'branchId' | 'choiceMembership') => {
      const next = { ...row };
      delete next[key];
      onChange(next);
    };
    return <fieldset className="grid gap-3 rounded-lg border border-border/70 p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {Object.entries(row).map(([key, child]) => <Field key={`${path.join('.')}.${key}`} name={key} value={child} path={[...path, key]} dataset={dataset} onChange={next => {
        if (path.includes('candidates') && key === 'kind') {
          const itemId = dataset.items[0]?.id ?? '';
          onChange(next === 'BRANCH' ? {id:row.id,kind:'BRANCH',branchId:''} : {id:row.id,kind:'ITEM',itemId});
          return;
        }
        if (path.includes('premiumSelector') && key === 'kind') {
          const selector = next === 'SECTION' ? { kind: next, courseVersionId: '', sectionVersionId: '' }
            : next === 'LESSON' ? { kind: next, courseVersionId: '', lessonVersionId: '' }
              : { kind: next, courseVersionId: '', resourceKey: '' };
          onChange({ ...row, ...selector });
          return;
        }
        if (path.includes('choiceMembership') && key === 'choiceSetId') {
          const choiceSet = currentRoadmap(dataset, path)?.choiceSets.find(choice => choice.id === next);
          onChange({ ...row, choiceSetId: next, candidateId: choiceSet?.candidates[0]?.id ?? '' });
          return;
        }
        if (key === 'access' && path.includes('resources')) {
          if (next === 'PREMIUM') onChange({ ...row, access: next, origin: 'CREATOR', creatorId: '', premiumSelector: { kind: 'SECTION', courseVersionId: '', sectionVersionId: '' } });
          else {
            const { creatorId: _creatorId, premiumSelector: _selector, ...free } = row;
            onChange({ ...free, access: next });
          }
          return;
        }
        if ((path.includes('candidates') || path.includes('placements') || path.includes('mappings') || path.includes('itemResourceMappings')) && key === 'itemId') {
          onChange(selectRoadmapItem(dataset, row, String(next)));
          return;
        }
        onChange({ ...row, [key]: next });
      }} depth={depth + 1} />)}
      {name === 'content' && <div className="flex flex-wrap gap-2">{(['examples', 'reviewQuestions', 'practice', 'learningReferences'] as const).filter(section => !(section in row)).map(section => <Button key={section} type="button" variant="outline" size="sm" onClick={() => onChange({ ...row, [section]: [] })}>Thêm phần {labelFor(section).toLocaleLowerCase()}</Button>)}</div>}
      {isPlacement && <div className="flex flex-wrap gap-2">{!('branchId' in row) && <Button type="button" variant="outline" size="sm" onClick={() => addOptional('branchId')}>Gán vào branch</Button>}{!('choiceMembership' in row) && <Button type="button" variant="outline" size="sm" onClick={() => addOptional('choiceMembership')}>Gán vào choice set</Button>}{'branchId' in row && <Button type="button" variant="ghost" size="sm" onClick={() => removeOptional('branchId')}>Bỏ branch</Button>}{'choiceMembership' in row && <Button type="button" variant="ghost" size="sm" onClick={() => removeOptional('choiceMembership')}>Bỏ choice set</Button>}</div>}
    </fieldset>;
  }

  if (typeof value === 'boolean') return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value} onChange={event => onChange(event.target.checked)} />{label}</label>;
  if (typeof value === 'number') {
    return <label className="grid gap-1.5 text-sm font-medium"><span>{label}</span><input type="number" className="h-10 rounded-lg border border-input bg-background px-3 font-normal" value={value} onChange={event => onChange(Number(event.target.value))} /></label>;
  }
  if (typeof value === 'string') {
    const choices = referenceChoices(name, path, dataset);
    const referenceNames = ['itemId', 'sourceId', 'resourceId', 'groupId', 'branchId', 'choiceSetId', 'candidateId', 'targetRoadmapId', 'fromPlacementId', 'toPlacementId'];
    if (choices?.length || referenceNames.includes(name)) {
      const options = [
        ...(choices ?? []),
        ...(value && !(choices ?? []).some(option => option.value === value) ? [{ value, label: `${value} · ID không còn trong dataset` }] : []),
      ];
      return <label className="grid gap-1.5 text-sm font-medium"><span>{label}</span><select disabled={options.length === 0} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal disabled:opacity-60" value={value} onChange={event => onChange(event.target.value)}><option value="">Chọn {label.toLocaleLowerCase()}</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><span className="text-xs font-normal text-muted-foreground">{options.length ? 'ID được giới hạn trong các lựa chọn hiện có; validator kiểm tra liên kết trước khi lưu.' : 'Chưa có bản ghi tham chiếu để chọn.'}</span></label>;
    }
  }
  const longText = typeof value === 'string' && (value.length > 120 || ['description', 'explanation', 'instructions', 'supports', 'reason', 'useBasis', 'context', 'scope', 'summary', 'answer', 'prompt', 'rationale'].includes(name));
  return <label className="grid gap-1.5 text-sm font-medium"><span>{label}</span>{longText
    ? <textarea className="min-h-24 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={String(value ?? '')} onChange={event => onChange(event.target.value)} aria-label={label} />
    : <input className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={String(value ?? '')} onChange={event => onChange(event.target.value)} aria-label={label} />}
  </label>;
}

export function RoadmapEditorField({ name, value, path, dataset, onChange }: FieldProps) {
  return <Field name={name} value={value} path={path} dataset={dataset} onChange={onChange} />;
}

export function makeRoadmapEditorRow(name: string, path: string[], dataset: RoadmapDataset): unknown {
  return createRow(name, path, dataset);
}
