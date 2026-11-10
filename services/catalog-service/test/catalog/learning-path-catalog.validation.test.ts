import { describe, expect, it } from 'vitest';
import { learningPathCatalogInputSchema, validateCatalogInput, validateCatalogUnitKnowledge } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.validation.js';

const input = {
  key: 'java-foundations',
  title: 'Java foundations',
  titleVi: 'Nền tảng Java',
  description: 'Core concepts before building Java services.',
  aliases: ['Java core'],
  audience: ['Developers starting with Java'],
  prerequisites: ['Basic programming'],
  outcomes: ['Read and explain basic Java code'],
  technologyKeys: ['java'],
  sections: [{
    key: 'java-core',
    title: 'Java Core',
    summary: 'Language basics used across Java applications.',
    order: 0,
    prerequisites: [],
    modules: [{
      key: 'types-and-control-flow',
      title: 'Types and control flow',
      summary: 'Use types and branches to express bounded decisions.',
      order: 0,
      estimatedMinutes: 25,
      prerequisites: [],
      references: [{ packVersionId: 'published-v1', unitKey: 'JAVA_TYPES' }],
      learnMore: [{ title: 'Java Language Basics', uri: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/', owner: 'Oracle', version: 'Java Tutorials', accessedAt: '2026-10-07T00:00:00.000Z' }],
      optionalCourses: [],
    }],
  }],
};

describe('learning path catalog input', () => {
  it('accepts an ordered path with exact versioned Unit references and reputable sources', () => {
    const parsed = learningPathCatalogInputSchema.parse(input);
    expect(validateCatalogInput(parsed)).toEqual([]);
  });

  it('preserves optional selection metadata and requires roles only for interview paths', () => {
    const parsed = learningPathCatalogInputSchema.parse({ ...input, selection: { mode: 'INTERVIEW', roleKey: 'java-backend' } });
    expect(parsed.selection).toEqual({ mode: 'INTERVIEW', roleKey: 'java-backend' });
    expect(() => learningPathCatalogInputSchema.parse({ ...input, selection: { mode: 'INTERVIEW' } })).toThrow();
    expect(() => learningPathCatalogInputSchema.parse({ ...input, selection: { mode: 'KNOWLEDGE', roleKey: 'java-backend' } })).toThrow();
  });

  it('restricts selection metadata to catalog slugs of at most 80 characters', () => {
    expect(() => learningPathCatalogInputSchema.parse({ ...input, selection: { mode: 'KNOWLEDGE', topicKey: 'Java_topic' } })).toThrow();
    expect(() => learningPathCatalogInputSchema.parse({ ...input, selection: { mode: 'INTERVIEW', roleKey: 'a'.repeat(81) } })).toThrow();
  });

  it('rejects repeated references and cyclic or dangling prerequisites', () => {
    const parsed = learningPathCatalogInputSchema.parse({
      ...input,
      sections: [{
        ...input.sections[0],
        modules: [
          { ...input.sections[0].modules[0], prerequisites: ['other-module', 'ghost'] },
          { ...input.sections[0].modules[0], key: 'other-module', order: 1, prerequisites: ['types-and-control-flow'] },
          { ...input.sections[0].modules[0], key: 'duplicate-ref', order: 2 },
        ],
      }],
    });
    expect(validateCatalogInput(parsed)).toEqual(expect.arrayContaining([
      'Unknown module prerequisite: ghost',
      'Module prerequisite cycle detected',
      'Duplicate exact pack version and Unit reference',
    ]));
  });

  it('rejects non-HTTPS/http external source URLs', () => {
    expect(() => learningPathCatalogInputSchema.parse({
      ...input,
      sections: [{
        ...input.sections[0],
        modules: [{ ...input.sections[0].modules[0], learnMore: [{ ...input.sections[0].modules[0].learnMore[0], uri: 'javascript:alert(1)' }] }],
      }],
    })).toThrow();
  });

  it('preserves source locators and rights metadata while rejecting credential-bearing URLs', () => {
    const source = {
      ...input.sections[0].modules[0].learnMore[0],
      locator: 'RFC 9110, Section 9.2',
      useBasis: 'REFERENCE_LINK_ONLY',
      attribution: 'Link to the original RFC; no text reused.',
    };
    const parsed = learningPathCatalogInputSchema.parse({
      ...input,
      sections: [{
        ...input.sections[0],
        modules: [{ ...input.sections[0].modules[0], learnMore: [source] }],
      }],
    });

    expect(parsed.sections[0]?.modules[0]?.learnMore[0]).toMatchObject({
      locator: 'RFC 9110, Section 9.2',
      useBasis: 'REFERENCE_LINK_ONLY',
      attribution: 'Link to the original RFC; no text reused.',
    });
    expect(() => learningPathCatalogInputSchema.parse({
      ...input,
      sections: [{
        ...input.sections[0],
        modules: [{
          ...input.sections[0].modules[0],
          learnMore: [{ ...source, uri: 'https://learner:secret@docs.example.test/reference' }],
        }],
      }],
    })).toThrow();
  });
});

describe('learning path catalog Unit knowledge gate', () => {
  const practice = (key: string) => ({ key, type: 'MULTIPLE_CHOICE', prompt: `Scenario ${key}: which boundary should be checked?`, expectedAnswer: 'A', successFeedback: 'Correct: check the response before updating state.', explanation: 'The response status identifies whether the operation succeeded before the client updates its state.', choices: [{ key: 'A', text: 'Response status' }, { key: 'B', text: 'Button color' }] });
  const unit = (key: string) => ({
    key,
    summary: 'Understand the HTTP response boundary before updating application state.',
    mentalModel: 'Treat the response as an explicit result that must be checked before continuing.',
    examples: ['Check status and payload before rendering success.'],
    misconceptions: ['A fulfilled network request does not prove an application operation succeeded.'],
    practiceItems: [1, 2].map((value) => practice(`${key}_${value}`)),
    sourceReferences: [{ title: 'HTTP semantics', uri: 'https://www.rfc-editor.org/rfc/rfc9110', version: 'RFC 9110', reviewedAt: '2026-10-01T00:00:00.000Z' }],
  });

  it('accepts four explained questions and reviewed source references across exact Units', () => {
    expect(validateCatalogUnitKnowledge([unit('HTTP'), unit('API')])).toEqual([]);
  });

  it('rejects an undersized quiz, unexplained answer, or non-HTTP source', () => {
    const insufficient = unit('HTTP');
    insufficient.practiceItems[0].explanation = 'Too short';
    insufficient.sourceReferences[0].uri = 'javascript:alert(1)';
    expect(validateCatalogUnitKnowledge([insufficient], 'http-basics')).toEqual(expect.arrayContaining([
      'Module http-basics quiz must contain between 4 and 20 questions',
      'Unit HTTP practice item HTTP_1 needs a useful answer explanation',
      'Unit HTTP source references must use HTTP or HTTPS URLs and include review metadata',
    ]));
  });

  it('rejects Foundation source URLs containing credentials', () => {
    const credentialed = unit('HTTP');
    credentialed.sourceReferences[0].uri = 'https://learner:secret@docs.example.test/reference';

    expect(validateCatalogUnitKnowledge([credentialed, unit('API')])).toContain(
      'Unit HTTP source references must use HTTP or HTTPS URLs and include review metadata',
    );
  });

  it('rejects duplicate quiz item keys and duplicate choice keys within one module', () => {
    const duplicateAcrossUnits = unit('DUPLICATE');
    const duplicateWithinUnit = unit('CHOICES');
    duplicateAcrossUnits.practiceItems[1].key = duplicateAcrossUnits.practiceItems[0].key;
    duplicateWithinUnit.practiceItems[0].choices[1].key = duplicateWithinUnit.practiceItems[0].choices[0].key;

    expect(validateCatalogUnitKnowledge([duplicateAcrossUnits, duplicateWithinUnit], 'identity-safe-quiz')).toEqual(expect.arrayContaining([
      'Module identity-safe-quiz quiz item keys must be unique',
      'Unit CHOICES practice item CHOICES_1 choice keys must be unique',
    ]));
  });
});
