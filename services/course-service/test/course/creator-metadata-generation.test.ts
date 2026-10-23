import { describe, expect, it } from 'vitest';
import { buildMetadataPrompt, metadataOutputSchema, readMetadataProviderConfig } from '../../src/course/creator-metadata-generation.js';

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
  it('requires dedicated credentials and explicit free-tier configuration without paid fallback', () => {
    expect(readMetadataProviderConfig({}).ready).toBe(false);
    expect(readMetadataProviderConfig({ COURSE_METADATA_GEMINI_API_KEY: 'fixture', COURSE_METADATA_FREE_TIER_CONFIRMED: 'true', COURSE_METADATA_GEMINI_MODEL: 'gemini-4-argon' }).ready).toBe(false);
    expect(readMetadataProviderConfig({ COURSE_METADATA_GEMINI_API_KEY: 'fixture', COURSE_METADATA_FREE_TIER_CONFIRMED: 'true' }).ready).toBe(true);
    expect(readMetadataProviderConfig({ DRAFT_ASSISTANCE_GEMINI_API_KEY: 'fixture' }).ready).toBe(false);
  });
});
