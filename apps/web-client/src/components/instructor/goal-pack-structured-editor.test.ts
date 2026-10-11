import { describe, expect, it } from 'vitest';
import { draftToEditorState, editorStateToInput } from '@/components/instructor/goal-pack-structured-editor';

describe('Foundation editorial draft editor round-trip', () => {
  it('preserves the guide, sources, and practice after an unrelated edit', () => {
    const guide = {
      schemaVersion: 1,
      coreIdeas: ['Types constrain values and operations.', 'Assignments bind a value to a declared variable.'],
      deepStudyPrompts: ['Compare primitive and reference types in Java.'],
      quizCountReason: 'A short conceptual lesson needs a focused self-check.',
      compatibleMetadata: { policy: 'retain' },
    };
    const source = { title: 'Dev.java', uri: 'https://dev.java/learn/', version: 'Java SE 21', reviewedAt: '2026-10-08T00:00:00.000Z', locator: 'Language basics' };
    const practice = { key: 'TYPE_ASSIGNMENT', type: 'TEXT', prompt: 'What values can this variable hold?', expectedAnswer: 'Integer values', successFeedback: 'Correct.', explanation: 'The declared primitive type limits the values that can be assigned to this variable.' };
    const draft = {
      key: 'JAVA_FOUNDATION', title: 'Java foundation', description: 'A focused introduction.', goalId: 'FOUNDATION',
      targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [],
      units: [{
        key: 'JAVA_TYPES', title: 'Java types', order: 0, conceptKey: 'types',
        summary: 'A concise explanation of Java types and their role in program behavior.',
        mentalModel: 'A declared type constrains which values and operations a variable may represent.',
        examples: ['int count = 3;'], counterexamples: ['Treating a String as a numeric type.'],
        misconceptions: ['A variable name alone determines its type.'], tradeoffs: [], verificationCues: [], prerequisiteKeys: [],
        assessmentBlueprint: { claims: [], rubric: [] }, workedExample: null, practiceItems: [practice],
        sourceReferences: [source], studyGuide: guide, freshnessAt: '2026-10-08T00:00:00.000Z', estimatedMinutes: 15,
        courseId: null, courseVersionId: null, lessonVersionId: null,
      }],
    };

    const editor = draftToEditorState(draft as never);
    editor.description = 'An unrelated pack description edit.';
    const input = editorStateToInput(editor);

    expect(input.description).toBe('An unrelated pack description edit.');
    expect(input.units[0]).toMatchObject({ conceptKey: 'types', studyGuide: guide, sourceReferences: [source], practiceItems: [practice] });
  });

  it('keeps legacy units without a guide on the mental-model path', () => {
    const editor = draftToEditorState({ units: [{ key: 'LEGACY', title: 'Legacy', mentalModel: 'This guide predates StudyGuide.' }] } as never);

    expect(editor.units[0]?.mentalModel).toBe('This guide predates StudyGuide.');
    expect(editorStateToInput(editor).units[0]).not.toHaveProperty('studyGuide');
  });

  it('retains an unsupported guide for explicit owner validation instead of dropping it', () => {
    const guide = { schemaVersion: 2, content: { future: true } };
    const editor = draftToEditorState({ units: [{ key: 'FUTURE', title: 'Future', studyGuide: guide }] } as never);

    expect(editorStateToInput(editor).units[0]).toMatchObject({ studyGuide: guide });
  });

  it('preserves an exact canonical relation target through a metadata round trip', () => {
    const knowledgeTarget = { nodeId: 'unit.java-types', nodeKind: 'UNIT', graphRevision: 8 };
    const editor = draftToEditorState({
      contributionMetadata: {
        schemaVersion: 1,
        author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
        scopeSummary: 'Supplementary explanation.',
        rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'attestation', hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Allowed.' },
        relations: [{ kind: 'ALTERNATIVE_EXPLANATION', rationale: 'Alternative example.', knowledgeTarget }],
      },
    } as never);

    expect(editorStateToInput(editor, { includeContributionMetadata: true }).contributionMetadata?.relations[0]).toMatchObject({ knowledgeTarget });
  });
});
