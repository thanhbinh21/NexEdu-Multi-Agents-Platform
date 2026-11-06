import { describe, expect, it } from 'vitest';
import {
  CreatorResourceKindSchema,
  CreatorSkillImportCommandSchema,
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
});
