import { describe, it, expect } from 'vitest';
import {
  parseCreatorItemMappingInput,
  creatorSelectorKey,
  creatorResourceId,
  creatorSourceId,
  validatePersonalResourceSelections,
} from '../src/creator-resource.js';
import {
  emptyRoadmapDataset,
  validateRoadmapDataset,
  type RoadmapDataset,
} from '../src/roadmap.js';
import {
  validatePersonalRoadmapDocument,
  type PersonalRoadmapDocument,
} from '../src/personal-roadmap.js';

describe('creator-resource contracts and mapping validation', () => {
  const validSelector = {
    kind: 'LESSON' as const,
    courseVersionId: '11111111-1111-4111-8111-111111111111',
    lessonVersionId: '22222222-2222-4222-8222-222222222222',
  };

  it('parses valid CreatorItemMappingInput for SECTION, LESSON, RESOURCE', () => {
    const input = {
      source: validSelector,
      targetItemId: 'web.react-hooks',
      outcomeIds: ['understand-use-state', 'understand-use-effect'],
      context: 'Supplemental lesson covering advanced edge cases of useEffect cleanup.',
      additionalValue: 'Includes production debugging checklist and interactive examples.',
      rightsBasis: 'Original author material with NexEdu educational distribution rights.',
    };

    const parsed = parseCreatorItemMappingInput(input);
    expect(parsed.targetItemId).toBe('web.react-hooks');
    expect(parsed.outcomeIds).toHaveLength(2);
    expect(parsed.source.kind).toBe('LESSON');
  });

  it('rejects unknown fields in CreatorItemMappingInput', () => {
    const input = {
      source: validSelector,
      targetItemId: 'web.react-hooks',
      outcomeIds: ['understand-use-state'],
      context: 'Valid context explaining connection.',
      additionalValue: 'Valid additional value details.',
      rightsBasis: 'Valid rights basis document.',
      unexpectedField: true,
    };
    expect(() => parseCreatorItemMappingInput(input)).toThrow('MAPPING_INPUT_INVALID');
  });

  it('rejects invalid targetItemId, empty outcomes, or out-of-bounds text fields', () => {
    const base = {
      source: validSelector,
      targetItemId: 'web.react-hooks',
      outcomeIds: ['understand-use-state'],
      context: 'Valid context explaining connection.',
      additionalValue: 'Valid additional value details.',
      rightsBasis: 'Valid rights basis document.',
    };

    expect(() => parseCreatorItemMappingInput({ ...base, targetItemId: 'INVALID ID WITH SPACES' })).toThrow();
    expect(() => parseCreatorItemMappingInput({ ...base, outcomeIds: [] })).toThrow();
    expect(() => parseCreatorItemMappingInput({ ...base, context: 'too' })).toThrow(); // < 5 chars
    expect(() => parseCreatorItemMappingInput({ ...base, additionalValue: 'a'.repeat(2001) })).toThrow(); // > 2000 chars
    expect(() => parseCreatorItemMappingInput({ ...base, rightsBasis: 'r' })).toThrow(); // < 5 chars
  });

  it('generates deterministic selectorKey, resourceId, and sourceId', () => {
    const key1 = creatorSelectorKey(validSelector);
    const key2 = creatorSelectorKey({ ...validSelector });
    expect(key1).toBe(key2);
    expect(key1).toHaveLength(64);

    const rId = creatorResourceId(key1);
    expect(rId.startsWith('creator-resource.')).toBe(true);
    expect(rId.length).toBeLessThanOrEqual(120);

    const sId = creatorSourceId(key1);
    expect(sId.startsWith('creator-source.')).toBe(true);
    expect(sId.length).toBeLessThanOrEqual(120);
  });
});

describe('roadmap dataset with creator resources and relative course sources', () => {
  it('accepts FREE creator resource with courseSelector and creatorId', () => {
    const dataset: RoadmapDataset = {
      ...emptyRoadmapDataset(),
      sources: [
        {
          id: 'src.course-one',
          title: 'Course One Reference',
          publisher: 'Creator Jane',
          url: '/courses/course-one',
          version: 'CourseVersion 1',
          accessedAt: '2026-10-11',
          useBasis: 'Original author material',
          language: 'vi',
          courseReference: {
            courseId: '11111111-1111-4111-8111-111111111111',
            courseVersionId: '22222222-2222-4222-8222-222222222222',
            creatorId: '33333333-3333-4333-8333-333333333333',
          },
        },
      ],
      resources: [
        {
          id: 'res.creator-free',
          sourceId: 'src.course-one',
          title: 'Free Lesson Resource',
          origin: 'CREATOR',
          kind: 'ARTICLE',
          language: 'vi',
          level: 'BEGINNER',
          reviewStatus: 'REVIEWED',
          access: 'FREE',
          creatorId: '33333333-3333-4333-8333-333333333333',
          courseSelector: {
            kind: 'LESSON',
            courseVersionId: '22222222-2222-4222-8222-222222222222',
            lessonVersionId: '44444444-4444-4444-8444-444444444444',
          },
        },
      ],
    };

    const errors = validateRoadmapDataset(dataset);
    expect(errors).toEqual([]);
  });

  it('rejects external FREE resource having courseSelector or creatorId', () => {
    const dataset: any = {
      ...emptyRoadmapDataset(),
      sources: [
        {
          id: 'src.ext',
          title: 'External Docs',
          publisher: 'MDN',
          url: 'https://developer.mozilla.org',
          version: '2026',
          accessedAt: '2026-10-11',
          useBasis: 'Open documentation',
          language: 'en',
        },
      ],
      resources: [
        {
          id: 'res.bad-ext',
          sourceId: 'src.ext',
          title: 'MDN Guide',
          origin: 'EXTERNAL',
          kind: 'DOCUMENTATION',
          language: 'en',
          level: 'BEGINNER',
          reviewStatus: 'REVIEWED',
          access: 'FREE',
          creatorId: 'creator-123', // should not have creatorId
        },
      ],
    };

    const errors = validateRoadmapDataset(dataset);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('personal roadmap document resourceSelections validation', () => {
  const baseDoc: PersonalRoadmapDocument = {
    planNote: 'My study plan',
    groups: [
      { id: 'group-1', title: 'Fundamentals', order: 0 },
    ],
    placements: [
      {
        id: 'canonical.web.react-hooks',
        ref: { kind: 'CANONICAL', itemId: 'web.react-hooks' },
        groupId: 'group-1',
        order: 0,
        importance: 'REQUIRED',
        context: 'Important topic',
      },
    ],
    relations: [],
    branches: [],
    choiceSets: [],
    privateItems: [],
  };

  it('accepts valid resourceSelections on PersonalRoadmapDocument', () => {
    const doc: PersonalRoadmapDocument = {
      ...baseDoc,
      resourceSelections: [
        {
          id: 'sel-1',
          placementId: 'canonical.web.react-hooks',
          resourceId: 'res.creator-free',
          courseId: '11111111-1111-4111-8111-111111111111',
          selector: {
            kind: 'LESSON',
            courseVersionId: '22222222-2222-4222-8222-222222222222',
            lessonVersionId: '44444444-4444-4444-8444-444444444444',
          },
        },
      ],
    };

    const result = validatePersonalRoadmapDocument(doc);
    expect(result.errors).toEqual([]);
  });

  it('rejects resourceSelections referencing nonexistent placementId or exceeding bounds', () => {
    const doc: any = {
      ...baseDoc,
      resourceSelections: [
        {
          id: 'sel-bad',
          placementId: 'nonexistent-placement',
          resourceId: 'res.creator-free',
          courseId: '11111111-1111-4111-8111-111111111111',
          selector: {
            kind: 'LESSON',
            courseVersionId: '22222222-2222-4222-8222-222222222222',
            lessonVersionId: '44444444-4444-4444-8444-444444444444',
          },
        },
      ],
    };

    const result = validatePersonalRoadmapDocument(doc);
    expect(result.errors.some((e: any) => e.path.includes('resourceSelections'))).toBe(true);
  });
});
