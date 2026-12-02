import { describe, expect, it, vi } from 'vitest';
import { AiProviderClient, type AiCapabilityProfile } from '@lms/nestjs-common';
import { buildMetadataPrompt, generateMetadata, isAllowedMetadataModel, metadataOutputSchema } from '../../src/modules/creator-assistance/course-metadata/creator-metadata-generation.js';

describe('Creator metadata generation', () => {
  it('passes the authorized Creator identity into central access checks and reports actual usage without a pricing policy', async () => {
    const generate = vi.spyOn(AiProviderClient.prototype, 'generateCapability').mockResolvedValue({ status: 'SETTLED',
      result: { text: JSON.stringify({ courseTitle: 'React thực hành' }), model: 'openai/gpt-oss-120b', providerCalls: 1 },
      usage: { inputTokens: 100, outputTokens: 12 },
    } as never);
    try {
      const result = await generateMetadata({ actorId: 'creator-1', requestId: 'request-1', courseId: 'course-1', revision: 1,
        profile: { configured: true, enabled: true, model: 'openai/gpt-oss-120b', termsVersion: 'terms-1', profileVersion: 'profile-1', maxOutputTokens: 2000,
          backupConsentProfile: { profileVersion: 'backup-1', termsVersion: 'terms-backup', model: 'deepseek-v4-flash', disclosure: 'Reviewed fallback' } } as AiCapabilityProfile,
        brief: { topic: 'React', audience: 'Developers', outcomes: 'Build a UI', language: 'vi', instructions: '' },
        sourceText: 'React', targets: [{ field: 'courseTitle' }], baseValues: { courseTitle: 'Old title' },
      });
      expect(generate.mock.calls[0]?.[0].provenance).toMatchObject({ actorId: 'creator-1' });
      expect(generate.mock.calls[0]?.[0].inputSchema).toBe('draft.text.v1');
      expect(generate.mock.calls[0]?.[0].backupConsent).toEqual({ accepted: true, profileVersion: 'backup-1', termsVersion: 'terms-backup' });
      expect(result.usage).toMatchObject({ inputTokens: 100, outputTokens: 12 });
      expect(result.usage).not.toHaveProperty('billingPolicy');
    } finally { generate.mockRestore(); }
  });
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
