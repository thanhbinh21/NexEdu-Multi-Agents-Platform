import { describe, expect, it } from 'vitest';
import {
  parseStudyMemoryItems,
  studyMemoryDeletePath,
  studyMemoryListSchema,
} from './study-memory-manager-state';

describe('study memory manager state', () => {
  it('accepts only the documented list contract and bounded memory fields', () => {
    const items = [{
      id: '11111111-1111-4111-8111-111111111111',
      revision: 1,
      topic: 'HTTP',
      observation: 'Nhầm cache-control với etag',
      observedAt: '2026-12-18T10:00:00.000Z',
    }];
    expect(parseStudyMemoryItems({ items })).toEqual(items);
    expect(parseStudyMemoryItems({ items: [{ ...items[0], extra: true }] })).toBeNull();
    expect(parseStudyMemoryItems({ items: [{ ...items[0], observation: '' }] })).toBeNull();
  });

  it('uses the item revision for a scoped forget request', () => {
    const memory = studyMemoryListSchema.parse({ items: [{
      id: '11111111-1111-4111-8111-111111111111', revision: 3,
      topic: 'HTTP', observation: 'Cache control', observedAt: '2026-12-18T10:00:00.000Z',
    }] }).items[0]!;
    expect(studyMemoryDeletePath(memory)).toBe('/api/learning-companion/memories/11111111-1111-4111-8111-111111111111?revision=3');
  });
});
