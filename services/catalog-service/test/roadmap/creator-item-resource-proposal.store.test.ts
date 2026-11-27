import { describe, expect, it, vi } from 'vitest';
import { CreatorItemMappingService } from '../../src/modules/editorial-mapping/application/creator-item-mapping.service.js';

describe('Creator Item resource proposal persistence', () => {
  it('reads a mapping from the dedicated proposal store and preserves the current Creator response', async () => {
    const findMany = vi.fn().mockResolvedValue([{
      id: 'proposal-1',
      courseId: 'course-1',
      courseVersionId: '11111111-1111-4111-8111-111111111111',
      creatorId: 'creator-1',
      sourceKind: 'SECTION',
      sectionVersionId: '22222222-2222-4222-8222-222222222222',
      lessonVersionId: null,
      resourceKey: null,
      targetItemId: 'item-react-hooks',
      context: 'Teaches state and effects in React.',
      outcomeIds: ['outcome-use-state'],
      additionalValue: null,
      rightsBasis: 'Creator authored this Course content.',
      editorIds: ['creator-1'],
      revision: 2,
      status: 'APPROVED',
      reviewReason: null,
      reviewedBy: 'admin-1',
      reviewedAt: new Date('2026-11-20T00:00:00.000Z'),
      createdAt: new Date('2026-11-19T00:00:00.000Z'),
      updatedAt: new Date('2026-11-20T00:00:00.000Z'),
    }]);
    const service = new CreatorItemMappingService(
      { creatorItemResourceProposal: { findMany } } as any,
      { getCatalogRevision: vi.fn().mockResolvedValue(8) } as any,
    );

    await expect(service.listCreator('creator-1')).resolves.toMatchObject({
      catalogRevision: 8,
      items: [{
        id: 'proposal-1',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        coverage: 'CONTEXT',
        outcomeIds: ['outcome-use-state'],
        status: 'APPROVED',
      }],
    });
  });
});
