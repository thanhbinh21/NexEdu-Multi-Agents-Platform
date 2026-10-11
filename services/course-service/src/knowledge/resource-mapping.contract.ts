import type {
  KnowledgeResourceMappingInput,
  KnowledgeResourceSource,
} from '@lms/types';

export class KnowledgeResourceMappingContractError extends Error {
  constructor(readonly code: string) { super(code); }
}

const sourceFields: Record<KnowledgeResourceSource['kind'], readonly string[]> = {
  COURSE: ['kind', 'courseVersionId'],
  SECTION: ['kind', 'courseVersionId', 'sectionVersionId'],
  LESSON: ['kind', 'courseVersionId', 'lessonVersionId'],
  RESOURCE: ['kind', 'courseVersionId', 'resourceKey'],
};

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function requiredString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 240;
}

export function normalizeKnowledgeResourceSource(value: unknown): KnowledgeResourceSource {
  const source = record(value);
  if (!source || !['COURSE', 'SECTION', 'LESSON', 'RESOURCE'].includes(String(source.kind))) {
    throw new KnowledgeResourceMappingContractError('SOURCE_SELECTOR_INVALID');
  }
  const kind = source.kind as KnowledgeResourceSource['kind'];
  if (Object.keys(source).some(key => !sourceFields[kind].includes(key))
    || !requiredString(source.courseVersionId)) {
    throw new KnowledgeResourceMappingContractError('SOURCE_SELECTOR_INVALID');
  }
  if (kind === 'SECTION' && !requiredString(source.sectionVersionId)
    || kind === 'LESSON' && !requiredString(source.lessonVersionId)
    || kind === 'RESOURCE' && !requiredString(source.resourceKey)) {
    throw new KnowledgeResourceMappingContractError('SOURCE_SELECTOR_INVALID');
  }
  return Object.fromEntries(sourceFields[kind].map(key => [key, source[key]])) as KnowledgeResourceSource;
}

export function parseKnowledgeResourceMappingInput(value: unknown): KnowledgeResourceMappingInput {
  const input = record(value);
  if (!input || Object.keys(input).some(key => !['source', 'targetNodeId', 'targetKind', 'coverage', 'context', 'expectedRevision'].includes(key))) {
    throw new KnowledgeResourceMappingContractError('MAPPING_INPUT_INVALID');
  }
  let source: KnowledgeResourceSource;
  try { source = normalizeKnowledgeResourceSource(input.source); }
  catch { throw new KnowledgeResourceMappingContractError('MAPPING_INPUT_INVALID'); }
  if (!requiredString(input.targetNodeId) || !['MODULE', 'UNIT'].includes(String(input.targetKind))
    || !['FULL', 'PARTIAL', 'CONTEXT'].includes(String(input.coverage))
    || typeof input.context !== 'string' || !input.context.trim() || input.context.trim().length > 1000) {
    throw new KnowledgeResourceMappingContractError('MAPPING_INPUT_INVALID');
  }
  if (input.expectedRevision !== undefined && (!Number.isInteger(input.expectedRevision) || Number(input.expectedRevision) < 1)) {
    throw new KnowledgeResourceMappingContractError('MAPPING_INPUT_INVALID');
  }
  return {
    source,
    targetNodeId: input.targetNodeId.trim(),
    targetKind: input.targetKind as 'MODULE' | 'UNIT',
    coverage: input.coverage as 'FULL' | 'PARTIAL' | 'CONTEXT',
    context: input.context.trim(),
    ...(input.expectedRevision === undefined ? {} : { expectedRevision: Number(input.expectedRevision) }),
  };
}
