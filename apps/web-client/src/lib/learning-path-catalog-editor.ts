import type { LearningPathCatalogInput } from '@lms/types';

type CatalogSectionInput = LearningPathCatalogInput['sections'][number];
type CatalogModuleInput = CatalogSectionInput['modules'][number];

export type DraftSource = CatalogModuleInput['learnMore'][number] & { editorId: string };
export type DraftModule = Omit<CatalogModuleInput, 'learnMore'> & { editorId: string; learnMore: DraftSource[] };
export type DraftSection = Omit<CatalogSectionInput, 'modules'> & { editorId: string; modules: DraftModule[] };
export type DraftState = Omit<LearningPathCatalogInput, 'sections'> & { sections: DraftSection[] };

let nextEditorId = 0;

export function catalogEditorId() {
  nextEditorId += 1;
  return `catalog-editor-${nextEditorId}`;
}

export function hydrateCatalogDraft(input: LearningPathCatalogInput): DraftState {
  return {
    ...input,
    sections: input.sections.map((section) => ({
      ...section,
      editorId: catalogEditorId(),
      modules: section.modules.map((module) => ({
        ...module,
        editorId: catalogEditorId(),
        learnMore: module.learnMore.map((source) => ({ ...source, editorId: catalogEditorId() })),
      })),
    })),
  };
}

export function catalogInputFromDraft(draft: DraftState): LearningPathCatalogInput {
  const { sections, ...metadata } = draft;
  return {
    ...metadata,
    sections: sections.map(({ editorId: _sectionEditorId, ...section }, order) => ({
      ...section,
      order,
      modules: section.modules.map(({ editorId: _moduleEditorId, learnMore, ...module }, moduleOrder) => ({
        ...module,
        order: moduleOrder,
        learnMore: learnMore.map(({ editorId: _sourceEditorId, ...source }) => source),
      })),
    })),
  };
}

export function emptyCatalogModule(index: number): DraftModule {
  return { editorId: catalogEditorId(), key: `module-${index + 1}`, title: '', summary: '', order: index, estimatedMinutes: 30, prerequisites: [], references: [], learnMore: [], optionalCourses: [] };
}

export function emptyCatalogSection(index: number): DraftSection {
  return { editorId: catalogEditorId(), key: `section-${index + 1}`, title: '', summary: '', order: index, prerequisites: [], modules: [emptyCatalogModule(0)] };
}

export function emptyCatalogDraft(): DraftState {
  return {
    key: '', title: '', titleVi: '', description: '', aliases: [], audience: [], prerequisites: [], outcomes: [], technologyKeys: [],
    selection: { mode: 'KNOWLEDGE' },
    sections: [{ editorId: catalogEditorId(), key: 'foundation', title: '', summary: '', order: 0, prerequisites: [], modules: [{ ...emptyCatalogModule(0), key: 'core' }] }],
  };
}
