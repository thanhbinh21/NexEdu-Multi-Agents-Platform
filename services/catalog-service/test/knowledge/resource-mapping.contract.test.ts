import { describe, expect, it } from 'vitest';
import { parseKnowledgeResourceMappingInput, normalizeKnowledgeResourceSource } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.contract.js';

describe('knowledge resource mapping selector contract', () => {
  it('accepts one exact pinned source selector', () => {
    expect(normalizeKnowledgeResourceSource({ kind: 'LESSON', courseVersionId: 'cv-1', lessonVersionId: 'lesson-4' }))
      .toEqual({ kind: 'LESSON', courseVersionId: 'cv-1', lessonVersionId: 'lesson-4' });
  });

  it('rejects selector fields that could make the source ambiguous', () => {
    expect(() => normalizeKnowledgeResourceSource({
      kind: 'LESSON', courseVersionId: 'cv-1', lessonVersionId: 'lesson-4', resourceKey: 'handout',
    })).toThrow('SOURCE_SELECTOR_INVALID');
  });

  it('requires useful context and a supported coverage value', () => {
    const base = {
      source: { kind: 'COURSE', courseVersionId: 'cv-1' },
      targetNodeId: 'unit-java', targetKind: 'UNIT', coverage: 'PARTIAL', context: 'Covers language basics',
    };
    expect(parseKnowledgeResourceMappingInput(base)).toEqual(base);
    expect(() => parseKnowledgeResourceMappingInput({ ...base, context: '  ' })).toThrow('MAPPING_INPUT_INVALID');
    expect(() => parseKnowledgeResourceMappingInput({ ...base, coverage: 'TOTAL' })).toThrow('MAPPING_INPUT_INVALID');
    expect(parseKnowledgeResourceMappingInput({ ...base, context: 'x'.repeat(1000) }).context).toHaveLength(1000);
    expect(() => parseKnowledgeResourceMappingInput({ ...base, context: 'x'.repeat(1001) })).toThrow('MAPPING_INPUT_INVALID');
  });

  it.each(['FULL', 'PARTIAL', 'CONTEXT'] as const)('accepts current coverage semantics %s', (coverage) => {
    expect(parseKnowledgeResourceMappingInput({
      source: { kind: 'COURSE', courseVersionId: 'cv-1' },
      targetNodeId: 'unit-java', targetKind: 'UNIT', coverage, context: 'Relevant learning context',
    }).coverage).toBe(coverage);
  });

  it('does not accept the legacy COMPREHENSIVE alias for new mapping writes', () => {
    expect(() => parseKnowledgeResourceMappingInput({
      source: { kind: 'COURSE', courseVersionId: 'cv-1' },
      targetNodeId: 'unit-java', targetKind: 'UNIT', coverage: 'COMPREHENSIVE', context: 'Legacy full coverage',
    })).toThrow('MAPPING_INPUT_INVALID');
  });
});
