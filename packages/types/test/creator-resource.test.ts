import { describe, expect, it } from 'vitest';
import {
  CreatorResourceKindSchema,
  CreatorSkillImportCommandSchema,
  CreatorSkillCompositionSchema,
} from '../src/creator-resource.js';

describe('Creator resource contracts', () => {
  it('accepts the two Course aggregate resource kinds', () => {
    expect(CreatorResourceKindSchema.parse('SKILL')).toBe('SKILL');
    expect(CreatorResourceKindSchema.parse('COURSE')).toBe('COURSE');
    expect(CreatorResourceKindSchema.parse('CONTENT')).toBe('CONTENT');
    expect(() => CreatorResourceKindSchema.parse('ROADMAP')).toThrow();
  });

  it('accepts a revision-bound Skill import command without trusting client content', () => {
    const command = CreatorSkillImportCommandSchema.parse({
      commandId: '11111111-1111-4111-8111-111111111111',
      expectedRevision: 4,
      sourceSkillId: 'skill-course-1',
      sourceVersionId: 'skill-version-2',
      replaceExisting: false,
    });

    expect(command.sourceVersionId).toBe('skill-version-2');
    expect(() => CreatorSkillImportCommandSchema.parse({
      ...command,
      sections: [{ title: 'client provided lesson body' }],
    })).toThrow();
  });

  it('accepts a same-owner Content source bound to its current draft revision', () => {
    const command = CreatorSkillImportCommandSchema.parse({
      commandId: '22222222-2222-4222-8222-222222222222',
      expectedRevision: 5,
      sourceKind: 'CONTENT',
      sourceContentId: 'content-1',
      expectedSourceRevision: 8,
      replaceExisting: true,
    });

    expect(command).toMatchObject({ sourceKind: 'CONTENT', sourceContentId: 'content-1', expectedSourceRevision: 8 });
    expect(() => CreatorSkillImportCommandSchema.parse({
      ...command,
      sourceVersionId: 'client-selected-version',
    })).toThrow();
  });

  it('stores a private Content source snapshot and revision in Course composition metadata', () => {
    const composition = CreatorSkillCompositionSchema.parse({
      schemaVersion: 1,
      imports: [{
        sourceKind: 'CONTENT',
        sourceSkillId: 'content-1',
        sourceSkillTitle: 'A private lesson',
        sourceVersionId: 'content-1',
        sourceVersionNumber: 1,
        sourceDraftRevision: 8,
        sourceFingerprint: 'content-fingerprint-8',
        sourceContentDocument: {
          title: 'A private lesson', description: 'A valid description for the private lesson.', priceVnd: 0,
          lesson: { stableLessonKey: 'lesson:lesson-1', title: 'A private lesson', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Private lesson body.' } },
          attachments: [], practice: [],
        },
        targetSectionKeys: ['section:target-1'], targetLessonKeys: ['lesson:target-2'],
      }],
    });

    expect(composition.imports[0]).toMatchObject({ sourceKind: 'CONTENT', sourceSkillId: 'content-1', sourceDraftRevision: 8 });
    expect(CreatorSkillCompositionSchema.safeParse({
      ...composition,
      imports: [{ ...composition.imports[0], sourceDraftRevision: -1 }],
    }).success).toBe(false);
  });
});
