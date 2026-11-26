import { describe, expect, it } from 'vitest';
import { buildMetadataPrompt, isAllowedMetadataModel, metadataOutputSchema } from '../../src/modules/creator-assistance/course-metadata/creator-metadata-generation.js';

describe('Creator metadata generation', () => {
  it('keeps writing instructions separate from the source, including the end of a long brief', () => {
    const prompt = buildMetadataPrompt({
      brief: { topic: 'React', audience: 'Senior developers', outcomes: 'Profile concurrent rendering', language: 'en', instructions: 'Keep it concise' },
      sourceText: 'Context '.repeat(100) + 'Use a profiler project at the end.',
      targets: [{ field: 'courseTitle' }], baseValues: { courseTitle: 'Old title' },
    });
    expect(prompt).toContain('Use a profiler project at the end.');
    expect(prompt).toContain('Senior developers');
    expect(prompt).toContain('language');
    expect(prompt).toContain('Do not copy instructions');
  });
  it('only asks for selected fields and exact existing chapter IDs', () => {
    const schema = metadataOutputSchema([{ field: 'sectionTitle', sectionId: 'chapter-a' }]);
    expect(JSON.stringify(schema)).not.toContain('courseTitle');
    expect(JSON.stringify(schema)).toContain('chapter-a');
    expect(schema.additionalProperties).toBe(false);
  });

  it('accepts only the profile primary or explicitly authorized backup model', () => {
    const profile = { model: 'hydrogen-primary', backupModel: 'openai/gpt-oss-120b' };
    expect(isAllowedMetadataModel(profile, 'hydrogen-primary')).toBe(true);
    expect(isAllowedMetadataModel(profile, 'openai/gpt-oss-120b')).toBe(true);
    expect(isAllowedMetadataModel(profile, 'unlisted-model')).toBe(false);
    expect(isAllowedMetadataModel({ model: 'hydrogen-primary' }, 'openai/gpt-oss-120b')).toBe(false);
  });
});
