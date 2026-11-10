import { describe, expect, it } from 'vitest';
import { CreateAssessmentSchema } from '../../src/modules/assessment/assessment.dto.js';

const item = {
  itemKey: 'Q1',
  prompt: 'Why can a retry be safe?',
  choices: [{ key: 'A', text: 'The operation is idempotent' }, { key: 'B', text: 'The network is fast' }],
  correctKey: 'A',
  points: 1,
};

describe('Phase 10 knowledge-check contract', () => {
  it('requires content mapping and versioned references for a knowledge check', () => {
    const result = CreateAssessmentSchema.safeParse({
      courseId: 'course-1', purpose: 'KNOWLEDGE_CHECK', title: 'Retry check', items: [item],
    });
    expect(result.success).toBe(false);
  });

  it('accepts a mapped knowledge check without changing legacy completion defaults', () => {
    const result = CreateAssessmentSchema.safeParse({
      courseId: 'course-1', purpose: 'KNOWLEDGE_CHECK', contentUnitKey: 'retry-basics',
      conceptKeys: ['retry-semantics'], definitionVersion: 'pack-v1',
      sourceReferences: [{ title: 'HTTP Semantics', uri: 'https://www.rfc-editor.org/rfc/rfc9110', version: '2022' }],
      title: 'Retry check', items: [item],
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.purpose).toBe('KNOWLEDGE_CHECK');
  });

  it('accepts stable published unit keys used by goal packs', () => {
    const result = CreateAssessmentSchema.safeParse({
      courseId: 'course-1', purpose: 'KNOWLEDGE_CHECK', contentUnitKey: 'RETRY_MENTAL_MODEL',
      conceptKeys: ['RETRY_REASONING'], definitionVersion: 'pack-v4',
      sourceReferences: [{ title: 'HTTP Semantics', uri: 'https://www.rfc-editor.org/rfc/rfc9110', version: '2022' }],
      title: 'Retry check', items: [item],
    });
    expect(result.success).toBe(true);
  });

  it('keeps old authoring payloads as course-completion assessments', () => {
    const result = CreateAssessmentSchema.safeParse({ courseId: 'course-1', title: 'Final', items: [item] });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.purpose).toBe('COURSE_COMPLETION');
  });
});
