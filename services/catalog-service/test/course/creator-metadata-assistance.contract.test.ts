import { describe, expect, it } from 'vitest';
import {
  applySelectionSchema,
  buildDeterministicMockPatch,
  canonicalMetadataTargets,
  createMetadataProposalSchema,
  metadataSourceHash,
  metadataTextPatchSchema,
  readMetadataAssistanceConfig,
} from '../../src/modules/creator-assistance/course-metadata/creator-metadata-assistance.contract.js';

const sectionId = '85918a65-7807-4db6-990a-7da74dc3631b';

describe('Course Creator metadata assistance contract', () => {
  it('accepts only selected course metadata and existing section targets', () => {
    expect(createMetadataProposalSchema.safeParse({
      commandId: 'a12a1f7f-4a10-45fd-9fd5-8d52305c7a21',
      expectedRevision: 2,
      context: 'Mục tiêu: giúp người học xây dựng API an toàn và dễ bảo trì.',
      targets: [{ field: 'courseTitle' }, { field: 'sectionTitle', sectionId }],
    }).success).toBe(true);
  });

  it('requires version-bound provider consent fields when consent is supplied', () => {
    const base = {
      commandId: 'a12a1f7f-4a10-45fd-9fd5-8d52305c7a21',
      expectedRevision: 2,
      context: 'Mục tiêu: giúp người học xây dựng API an toàn và dễ bảo trì.',
      targets: [{ field: 'courseTitle' }],
      brief: { topic: 'API', audience: 'Người mới học', outcomes: 'Xây dựng được API an toàn', language: 'vi', instructions: '' },
    };
    expect(createMetadataProposalSchema.safeParse({ ...base, providerConsent: { accepted: true, termsVersion: 'terms-v2', profileVersion: 'profile-v2' } }).success).toBe(true);
    expect(createMetadataProposalSchema.safeParse({ ...base, providerConsent: true }).success).toBe(false);
    expect(createMetadataProposalSchema.safeParse({ ...base, providerConsent: { accepted: true, termsVersion: 'terms-v2' } }).success).toBe(false);
  });

  it.each([
    { extra: 'field', targets: [{ field: 'publishState' }] },
    { extra: 'section id', targets: [{ field: 'sectionTitle', sectionId: 'unknown-section' }] },
    { extra: 'target id', targets: [{ field: 'sectionTitle', sectionId }], expectedRevision: undefined },
  ])('rejects an unknown or incomplete $extra request', ({ targets, expectedRevision }) => {
    const result = createMetadataProposalSchema.safeParse({
      commandId: 'a12a1f7f-4a10-45fd-9fd5-8d52305c7a21',
      expectedRevision: expectedRevision ?? 2,
      context: 'Mục tiêu: giúp người học xây dựng API an toàn và dễ bảo trì.',
      targets,
      publish: true,
    });
    expect(result.success).toBe(false);
  });

  it('rejects duplicate, empty and excessive targets or context', () => {
    const base = {
      commandId: 'a12a1f7f-4a10-45fd-9fd5-8d52305c7a21',
      expectedRevision: 2,
      context: 'Mục tiêu: giúp người học xây dựng API an toàn và dễ bảo trì.',
    };
    expect(createMetadataProposalSchema.safeParse({ ...base, targets: [{ field: 'courseTitle' }, { field: 'courseTitle' }] }).success).toBe(false);
    expect(createMetadataProposalSchema.safeParse({ ...base, targets: [] }).success).toBe(false);
    expect(createMetadataProposalSchema.safeParse({ ...base, context: 'short' }).success).toBe(false);
    expect(createMetadataProposalSchema.safeParse({ ...base, context: 'x'.repeat(8_001), targets: [{ field: 'courseTitle' }] }).success).toBe(false);
    expect(createMetadataProposalSchema.safeParse({
      ...base,
      targets: Array.from({ length: 51 }, (_, index) => ({ field: 'sectionTitle', sectionId: `85918a65-7807-4db6-990a-${String(index).padStart(12, '0')}` })),
    }).success).toBe(false);
  });

  it('enforces assistance-specific title and description limits without allowing extra fields', () => {
    expect(metadataTextPatchSchema.safeParse({ courseTitle: 'x'.repeat(121) }).success).toBe(false);
    expect(metadataTextPatchSchema.safeParse({ courseDescription: 'short' }).success).toBe(false);
    expect(metadataTextPatchSchema.safeParse({ sectionTitles: [{ sectionId, title: 'x'.repeat(121) }] }).success).toBe(false);
    expect(metadataTextPatchSchema.safeParse({ courseTitle: 'A safe Course title', price: 1 }).success).toBe(false);
    expect(metadataTextPatchSchema.safeParse({ courseTitle: 'A safe Course title' }).success).toBe(true);
  });

  it('requires an explicit non-empty subset of proposal targets for Apply', () => {
    const base = {
      commandId: 'a12a1f7f-4a10-45fd-9fd5-8d52305c7a21',
      expectedRevision: 2,
    };
    expect(applySelectionSchema.safeParse({ ...base, targets: [{ field: 'courseTitle' }] }).success).toBe(true);
    expect(applySelectionSchema.safeParse({ ...base, targets: [] }).success).toBe(false);
    expect(applySelectionSchema.safeParse({ ...base, targets: [{ field: 'courseDescription' }, { field: 'courseDescription' }] }).success).toBe(false);
  });

  it('keeps assistance and provider mode disabled by default and fails closed on unsafe configuration', () => {
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toMatchObject({ enabled: false, mode: 'disabled', available: false, invalid: false });
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'development', COURSE_METADATA_ASSISTANCE_ENABLED: 'true', COURSE_METADATA_ASSISTANCE_MODE: 'ai' } as NodeJS.ProcessEnv))
      .toMatchObject({ enabled: true, mode: 'ai', available: true, invalid: false });
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'development', COURSE_METADATA_ASSISTANCE_ENABLED: 'true', COURSE_METADATA_ASSISTANCE_MODE: 'gemini' } as NodeJS.ProcessEnv))
      .toMatchObject({ available: false, invalid: true });
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'development', COURSE_METADATA_ASSISTANCE_MODE: 'mock' } as NodeJS.ProcessEnv).available).toBe(false);
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'production', COURSE_METADATA_ASSISTANCE_ENABLED: 'true', COURSE_METADATA_ASSISTANCE_MODE: 'mock' } as NodeJS.ProcessEnv)).toMatchObject({ available: false, invalid: true });
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'development', COURSE_METADATA_ASSISTANCE_ENABLED: 'true', COURSE_METADATA_ASSISTANCE_MODE: 'provider' } as NodeJS.ProcessEnv)).toMatchObject({ available: false, invalid: true });
    expect(readMetadataAssistanceConfig({ NODE_ENV: 'test', COURSE_METADATA_ASSISTANCE_ENABLED: 'true', COURSE_METADATA_ASSISTANCE_MODE: 'mock' } as NodeJS.ProcessEnv).available).toBe(true);
  });

  it('produces stable explicitly mocked output and source hashes independent of target ordering', () => {
    const targets = [{ field: 'courseTitle' as const }, { field: 'sectionTitle' as const, sectionId }];
    const input = { targets, context: 'Mục tiêu: giải thích HTTP và thiết kế API an toàn cho hệ thống học trực tuyến.', baseValues: { [`sectionTitle:${sectionId}`]: 'HTTP cơ bản' } };
    expect(buildDeterministicMockPatch(input)).toEqual(buildDeterministicMockPatch(input));
    expect(canonicalMetadataTargets(targets)).toEqual(canonicalMetadataTargets([...targets].reverse()));
    expect(metadataSourceHash({ actorId: 'creator-1', courseId: 'course-1', revision: 4, ...input })).toBe(
      metadataSourceHash({ actorId: 'creator-1', courseId: 'course-1', revision: 4, ...input, targets: [...targets].reverse() }),
    );
    expect(metadataSourceHash({ actorId: 'creator-2', courseId: 'course-1', revision: 4, ...input })).not.toBe(
      metadataSourceHash({ actorId: 'creator-1', courseId: 'course-1', revision: 4, ...input }),
    );
  });
});
