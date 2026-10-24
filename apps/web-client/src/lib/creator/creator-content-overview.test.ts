import { describe, expect, it } from 'vitest';
import type { CreatorGoalPackDto } from '@/app/actions/instructor';
import { getCreatorPackOverview } from './creator-content-overview';

function pack(key: string, status: string, updatedAt: string, unitCount = 1): CreatorGoalPackDto {
  return {
    id: key,
    key,
    title: key,
    description: null,
    ownerId: 'creator-1',
    versions: [{
      id: `version-${key}`,
      packId: key,
      version: 1,
      goalId: 'FOUNDATION',
      title: key,
      description: null,
      status,
      ownerId: 'creator-1',
      publishedAt: status === 'PUBLISHED' ? updatedAt : null,
      updatedAt,
      unitCount,
    }],
  };
}

describe('Creator public knowledge overview', () => {
  it('keeps an unavailable owner response unknown instead of showing zero contributions', () => {
    expect(getCreatorPackOverview(null)).toEqual({ publishedPackCount: null, rows: [] });
  });

  it('counts published packs, includes draft work, excludes retired versions, and sorts recent rows', () => {
    const summary = getCreatorPackOverview([
      pack('older-public', 'PUBLISHED', '2026-09-01T00:00:00.000Z'),
      pack('new-draft', 'DRAFT', '2026-09-26T00:00:00.000Z'),
      pack('retired', 'RETIRED', '2026-09-27T00:00:00.000Z'),
      pack('newer-public', 'PUBLISHED', '2026-09-25T00:00:00.000Z'),
    ]);

    expect(summary.publishedPackCount).toBe(2);
    expect(summary.rows.map((row) => row.id)).toEqual(['version-new-draft', 'version-newer-public', 'version-older-public']);
    expect(summary.rows.map((row) => row.status)).toEqual(['DRAFT', 'PUBLISHED', 'PUBLISHED']);
  });
});
