import { beforeEach, describe, expect, it, vi } from 'vitest';
import { creatorResourceId, creatorSourceId } from '@lms/types';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true, statusCode: 200 })),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
}));

const cacheMocks = vi.hoisted(() => ({
  cacheInvalidate: vi.fn(),
  cacheInvalidatePattern: vi.fn(),
}));

vi.mock('@lms/cache', () => ({
  cacheGet: vi.fn((_key: string, loader: () => unknown) => loader()),
  cacheInvalidate: cacheMocks.cacheInvalidate,
  cacheInvalidatePattern: cacheMocks.cacheInvalidatePattern,
}));

const { CreatorItemMappingController } = await import('../../src/modules/editorial-mapping/api/creator-item-mapping.controller.js');
const { CreatorItemMappingService } = await import('../../src/modules/editorial-mapping/application/creator-item-mapping.service.js');
const { RoadmapService } = await import('../../src/modules/roadmap-catalog/application/roadmap.service.js');

function responseRecorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    locals: {},
    status(code: number) {
      state.status = code;
      return response;
    },
    json(body: unknown) {
      state.body = body;
      return body;
    },
  };
  return { response, state };
}

describe('Canonical Item Mapping Proposal & Catalog Materialization (WP04)', () => {
  let prisma: any;
  let roadmapService: InstanceType<typeof RoadmapService>;
  let itemMappingService: InstanceType<typeof CreatorItemMappingService>;
  let controller: InstanceType<typeof CreatorItemMappingController>;

  const sampleDraftDataset = {
    id: 'nexedu-roadmaps',
    roadmaps: [],
    sources: [
      {
        id: 'source-react',
        title: 'React Documentation',
        publisher: 'Meta',
        version: '18',
        accessedAt: '2026-01-01',
        useBasis: 'OFFICIAL_DOCUMENTATION',
        language: 'en',
        url: 'https://react.dev',
      },
    ],
    resources: [],
    items: [
      {
        id: 'item-react-hooks',
        title: 'React Hooks',
        summary: 'Understand useState and useEffect',
        content: {
          scope: 'In scope for React hooks fundamentals',
          inScope: ['useState', 'useEffect'],
          outOfScope: ['Class components'],
          sourceIds: ['source-react'],
          outcomes: [
            { id: 'outcome-use-state', description: 'State hook usage' },
            { id: 'outcome-use-effect', description: 'Effect hook usage' },
          ],
          coreIdeas: [
            {
              id: 'idea-state',
              title: 'State idea',
              explanation: 'Explaining state hook',
              sourceIds: ['source-react'],
              outcomeIds: ['outcome-use-state', 'outcome-use-effect'],
            },
          ],
        },
        provenance: {
          derivation: 'NEXEDU_AUTHORED',
          topic: 'Frontend',
          sourceIds: ['source-react'],
          accessedAt: '2026-01-02',
          sourceRevision: '1',
          editorId: 'system',
        },
      },
    ],
    itemResourceMappings: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      course: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      courseVersion: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
      },
      knowledgeResourceMapping: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
        update: vi.fn(),
      },
      roadmapCatalogState: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'canonical',
          revision: 5,
          status: 'DRAFT',
          draftDataset: sampleDraftDataset,
          editedBy: [],
        }),
        upsert: vi.fn().mockResolvedValue({
          id: 'canonical',
          revision: 5,
          status: 'DRAFT',
          draftDataset: sampleDraftDataset,
          editedBy: [],
        }),
        update: vi.fn().mockResolvedValue({
          id: 'canonical',
          revision: 6,
          status: 'DRAFT',
          draftDataset: sampleDraftDataset,
          editedBy: ['admin-1'],
        }),
      },
      creatorWorkflowCommand: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => {
        if (typeof cb === 'function') {
          return cb(prisma);
        }
        return Promise.all(cb);
      }),
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'course-1' }]),
    };

    roadmapService = new RoadmapService(prisma, {} as any);
    itemMappingService = new CreatorItemMappingService(prisma, roadmapService);
    controller = new CreatorItemMappingController(itemMappingService);
  });

  it('returns a bounded error for unexpected mapping failures even when the error has an HTTP-like status', async () => {
    itemMappingService.listCreator = vi.fn().mockRejectedValue(Object.assign(
      new Error('Prisma query failed at C:\\internal\\course-service\\secret.sql SELECT password'),
      { status: 503 },
    ));
    const { response, state } = responseRecorder();

    await controller.listCreator({
      headers: { 'x-trace-id': 'trace-unexpected-mapping' },
      query: {},
      user: { userId: 'creator-1', userRole: 'CREATOR' },
    } as any, response);

    expect(state.status).toBe(503);
    expect(state.body).toMatchObject({
      success: false,
      trace_id: 'trace-unexpected-mapping',
      message: 'Creator item mapping service temporarily unavailable. Please retry later.',
    });
    expect(JSON.stringify(state.body)).not.toMatch(/Prisma|secret\.sql|password|course-service/i);
  });

  describe('Propose Item Mapping (POST /api/creator/roadmap/mappings)', () => {
    it('creates new Item mapping proposal and records command receipt', async () => {
      prisma.courseVersion.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        courseId: 'course-1',
        status: 'PUBLISHED',
        title: 'React Fundamentals',
        description: 'Complete guide',
        price: 200000,
        versionNumber: 1,
        course: {
          id: 'course-1',
          instructorId: 'creator-1',
          status: 'PUBLISHED',
          slug: 'react-fundamentals',
          title: 'React Fundamentals',
          draftEditorIds: ['creator-1'],
        },
        sections: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            title: 'Hooks Section',
            lessons: [
              {
                id: '33333333-3333-4333-8333-333333333333',
                title: 'useState Deep Dive',
                type: 'VIDEO',
                isFree: false,
              },
            ],
          },
        ],
      });
      prisma.knowledgeResourceMapping.findFirst.mockResolvedValue(null);
      prisma.knowledgeResourceMapping.create.mockResolvedValue({
        id: 'map-new-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        sourceKind: 'LESSON',
        sourceKey: 'sample-source-key',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        coverage: 'CONTEXT',
        context: 'Supplemental detailed video explaining useState mechanics and common traps.',
        outcomeIds: ['outcome-use-state'],
        additionalValue: 'Visual animation of re-rendering phases.',
        rightsBasis: 'Original author instructor rights granted for NexEdu.',
        editorIds: ['creator-1'],
        revision: 1,
        status: 'PROPOSED',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const { response, state } = responseRecorder();
      await controller.createProposal(
        {
          headers: { 'x-trace-id': 'trace-prop-1' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            source: {
              kind: 'LESSON',
              courseVersionId: '11111111-1111-4111-8111-111111111111',
              lessonVersionId: '33333333-3333-4333-8333-333333333333',
            },
            targetItemId: 'item-react-hooks',
            outcomeIds: ['outcome-use-state'],
            context: 'Supplemental detailed video explaining useState mechanics and common traps.',
            additionalValue: 'Visual animation of re-rendering phases.',
            rightsBasis: 'Original author instructor rights granted for NexEdu.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(201);
      expect(state.body.data.targetItemId).toBe('item-react-hooks');
      expect(state.body.data.status).toBe('PROPOSED');
      expect(state.body.data.catalogRevision).toBe(5);
      expect(prisma.knowledgeResourceMapping.create).toHaveBeenCalled();
    });

    it('rechecks source rights under the Course lock before creating a sibling proposal', async () => {
      prisma.courseVersion.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        courseId: 'course-1',
        status: 'PUBLISHED',
        versionNumber: 1,
        course: { id: 'course-1', instructorId: 'creator-1', draftEditorIds: [] },
        sections: [{
          id: '22222222-2222-4222-8222-222222222222',
          lessons: [{ id: '33333333-3333-4333-8333-333333333333', title: 'Lesson', type: 'VIDEO', isFree: false }],
        }],
      });
      // Preflight sees no sibling. A concurrent proposal commits one while this command waits for the Course lock.
      prisma.knowledgeResourceMapping.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ rightsBasis: 'Different source rights granted to NexEdu' });

      await expect(itemMappingService.createProposal('creator-1', {
        commandId: 'abababab-abab-4bab-8bab-abababababab',
        source: {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        targetItemId: 'item-react-hooks',
        outcomeIds: ['outcome-use-state'],
        context: 'This supplemental lesson explains the selected outcome.',
        rightsBasis: 'Original author rights granted to NexEdu',
      })).rejects.toMatchObject({ code: 'RIGHTS_BASIS_CONFLICT', statusCode: 409 });

      expect(prisma.knowledgeResourceMapping.findFirst).toHaveBeenCalledTimes(3);
      expect(prisma.knowledgeResourceMapping.create).not.toHaveBeenCalled();
    });

    it('rejects with 409 MAPPING_EXISTS if exact (targetItemId, sourceKey) exists', async () => {
      prisma.courseVersion.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        courseId: 'course-1',
        status: 'PUBLISHED',
        course: {
          id: 'course-1',
          instructorId: 'creator-1',
          draftEditorIds: [],
        },
        sections: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            lessons: [
              {
                id: '33333333-3333-4333-8333-333333333333',
                title: 'Lesson 1',
                type: 'VIDEO',
              },
            ],
          },
        ],
      });
      prisma.knowledgeResourceMapping.findFirst.mockResolvedValue({
        id: 'existing-map-1',
      });

      const { response, state } = responseRecorder();
      await controller.createProposal(
        {
          headers: { 'x-trace-id': 'trace-prop-dup' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            source: {
              kind: 'LESSON',
              courseVersionId: '11111111-1111-4111-8111-111111111111',
              lessonVersionId: '33333333-3333-4333-8333-333333333333',
            },
            targetItemId: 'item-react-hooks',
            outcomeIds: ['outcome-use-state'],
            context: 'Supplemental detailed video explaining useState mechanics.',
            additionalValue: 'Visual animation of re-rendering.',
            rightsBasis: 'Original author instructor rights granted for NexEdu.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('MAPPING_EXISTS');
      expect(prisma.knowledgeResourceMapping.create).not.toHaveBeenCalled();
    });

    it('rejects with 400 if outcomeId does not belong to targetItem', async () => {
      prisma.courseVersion.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        courseId: 'course-1',
        status: 'PUBLISHED',
        course: {
          id: 'course-1',
          instructorId: 'creator-1',
          draftEditorIds: [],
        },
        sections: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            lessons: [
              {
                id: '33333333-3333-4333-8333-333333333333',
                title: 'Lesson 1',
                type: 'VIDEO',
              },
            ],
          },
        ],
      });

      const { response, state } = responseRecorder();
      await controller.createProposal(
        {
          headers: { 'x-trace-id': 'trace-prop-invalid-outcome' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            source: {
              kind: 'LESSON',
              courseVersionId: '11111111-1111-4111-8111-111111111111',
              lessonVersionId: '33333333-3333-4333-8333-333333333333',
            },
            targetItemId: 'item-react-hooks',
            outcomeIds: ['non-existent-outcome-id'],
            context: 'Supplemental detailed video explaining useState mechanics.',
            rightsBasis: 'Original author instructor rights granted for NexEdu.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(400);
      expect(state.body.message).toContain('INVALID_OUTCOME_IDS');
    });
  });

  describe('Update Item Mapping (PUT /api/creator/roadmap/mappings/:id)', () => {
    it('allows proposal creator to update context and accumulates editorIds', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        sourceKind: 'LESSON',
        sourceKey: 'sample-key',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        coverage: 'CONTEXT',
        context: 'Initial context explanation',
        outcomeIds: ['outcome-use-state'],
        rightsBasis: 'Creator basis',
        editorIds: ['creator-1'],
        revision: 1,
        status: 'PROPOSED',
      });
      prisma.knowledgeResourceMapping.update.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        sourceKind: 'LESSON',
        sourceKey: 'sample-key',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        coverage: 'CONTEXT',
        context: 'Updated expanded context explanation for useState.',
        outcomeIds: ['outcome-use-state', 'outcome-use-effect'],
        rightsBasis: 'Updated rights basis description.',
        editorIds: ['creator-1', 'editor-2'],
        revision: 2,
        status: 'PROPOSED',
      });

      const { response, state } = responseRecorder();
      await controller.updateProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-update-1' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            expectedRevision: 1,
            expectedCatalogRevision: 5,
            context: 'Updated expanded context explanation for useState.',
            outcomeIds: ['outcome-use-state', 'outcome-use-effect'],
            rightsBasis: 'Updated rights basis description.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.revision).toBe(2);
      expect(prisma.knowledgeResourceMapping.update).toHaveBeenCalled();
    });

    it('rejects a non-owner attempting to update a proposal with 403 FORBIDDEN', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-owned',
        targetKind: 'ITEM',
        creatorId: 'original-creator',
        status: 'PROPOSED',
        revision: 1,
      });

      await expect(itemMappingService.updateProposal('different-creator', 'map-owned', {
        commandId: 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
        expectedRevision: 1,
        expectedCatalogRevision: 5,
        context: 'Valid revised mapping context.',
        outcomeIds: ['outcome-use-state'],
        rightsBasis: 'Valid rights basis from author.',
      })).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

      expect(prisma.creatorWorkflowCommand.findUnique).not.toHaveBeenCalled();
      expect(prisma.knowledgeResourceMapping.update).not.toHaveBeenCalled();
    });

    it('rejects with 409 REVISION_CONFLICT if expectedRevision is stale', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        targetKind: 'ITEM',
        creatorId: 'creator-1',
        status: 'PROPOSED',
        revision: 3,
      });

      const { response, state } = responseRecorder();
      await controller.updateProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-update-stale' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
            expectedRevision: 2, // stale!
            expectedCatalogRevision: 5,
            context: 'Updated context explanation.',
            outcomeIds: ['outcome-use-state'],
            rightsBasis: 'Rights basis.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('REVISION_CONFLICT');
    });

    it('rejects with 409 REVISION_CONFLICT if expectedCatalogRevision is stale', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        targetKind: 'ITEM',
        creatorId: 'creator-1',
        status: 'PROPOSED',
        revision: 1,
      });

      const { response, state } = responseRecorder();
      await controller.updateProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-update-stale-catalog' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
            expectedRevision: 1,
            expectedCatalogRevision: 4, // stale catalog revision (current is 5)
            context: 'Updated context explanation.',
            outcomeIds: ['outcome-use-state'],
            rightsBasis: 'Rights basis.',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(409);
      expect(state.body.message).toContain('REVISION_CONFLICT');
    });

    it('rejects an update when the locked row was reviewed after the stale preflight read', async () => {
      const proposal = {
        id: 'map-race',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        sourceKind: 'LESSON',
        sourceKey: 'source-key-hooks',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        context: 'Current approved context',
        outcomeIds: ['outcome-use-state'],
        rightsBasis: 'Original author rights granted to NexEdu',
        editorIds: ['creator-1'],
        revision: 2,
        status: 'APPROVED',
      };
      prisma.knowledgeResourceMapping.findUnique
        .mockResolvedValueOnce({ ...proposal, revision: 1, status: 'PROPOSED' })
        .mockResolvedValueOnce(proposal);

      await expect(itemMappingService.updateProposal('creator-1', 'map-race', {
        commandId: 'acacacac-acac-4cac-8cac-acacacacacac',
        expectedRevision: 1,
        expectedCatalogRevision: 5,
        context: 'A replacement context that has not been reviewed.',
        outcomeIds: ['outcome-use-state'],
        rightsBasis: 'Original author rights granted to NexEdu',
      })).rejects.toMatchObject({ code: 'INVALID_STATE', statusCode: 409 });

      expect(prisma.knowledgeResourceMapping.update).not.toHaveBeenCalled();
    });
  });

  describe('Withdraw Item Mapping (POST /api/creator/roadmap/mappings/:id/withdraw)', () => {
    it('rejects withdrawal if another command withdrew the mapping after preflight', async () => {
      const proposal = {
        id: 'map-withdraw-race',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        sourceKind: 'LESSON',
        sourceKey: 'source-key-1',
      };
      prisma.knowledgeResourceMapping.findUnique
        .mockResolvedValueOnce({ ...proposal, status: 'PROPOSED', revision: 1 })
        .mockResolvedValueOnce({ ...proposal, status: 'WITHDRAWN', revision: 2 });

      await expect(itemMappingService.withdrawProposal('creator-1', 'map-withdraw-race', {
        commandId: 'cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd',
        expectedRevision: 1,
        expectedCatalogRevision: 5,
        reason: 'No longer aligned with the Item outcomes',
      })).rejects.toMatchObject({ code: 'INVALID_STATE', statusCode: 409 });

      expect(prisma.knowledgeResourceMapping.update).not.toHaveBeenCalled();
    });

    it('allows creator to withdraw PROPOSED mapping', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        creatorId: 'creator-1',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        sourceKind: 'LESSON',
        sourceKey: 'source-key-1',
        status: 'PROPOSED',
        revision: 1,
      });
      prisma.knowledgeResourceMapping.update.mockResolvedValue({
        id: 'map-1',
        status: 'WITHDRAWN',
        revision: 2,
      });

      const { response, state } = responseRecorder();
      await controller.withdrawProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-withdraw-1' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: '12121212-1212-4212-8212-121212121212',
            expectedRevision: 1,
            expectedCatalogRevision: 5,
            reason: 'Creator decided to withdraw this mapping',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.result.status).toBe('WITHDRAWN');
      expect(prisma.knowledgeResourceMapping.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'map-1' },
          data: expect.objectContaining({ status: 'WITHDRAWN' }),
        }),
      );
    });

    it('unmaterializes mapping from catalog if withdrawing an APPROVED mapping', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-approved-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        creatorId: 'creator-1',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        sourceKind: 'LESSON',
        sourceKey: 'source-key-1',
        status: 'APPROVED',
        revision: 2,
      });
      prisma.knowledgeResourceMapping.update.mockResolvedValue({
        id: 'map-approved-1',
        status: 'WITHDRAWN',
        revision: 3,
      });
      prisma.roadmapCatalogState.findUnique.mockResolvedValueOnce({
        id: 'canonical',
        revision: 5,
        draftDataset: {
          ...sampleDraftDataset,
          resources: [
            {
              id: creatorResourceId('source-key-1'),
              sourceId: creatorSourceId('source-key-1'),
              title: 'Resource',
              language: 'en',
              level: 'BEGINNER',
              origin: 'CREATOR',
              kind: 'COURSE',
              reviewStatus: 'REVIEWED',
              access: 'PREMIUM',
              creatorId: 'creator-1',
              premiumSelector: {
                kind: 'LESSON',
                courseVersionId: '11111111-1111-4111-8111-111111111111',
                lessonVersionId: '33333333-3333-4333-8333-333333333333',
              },
            },
          ],
          itemResourceMappings: [
            {
              itemId: 'item-react-hooks',
              resourceId: creatorResourceId('source-key-1'),
              supports: 'Context',
              outcomeIds: ['outcome-use-state'],
              status: 'REVIEWED',
            },
          ],
        },
        editedBy: [],
      });

      const { response, state } = responseRecorder();
      await controller.withdrawProposal(
        'map-approved-1',
        {
          headers: { 'x-trace-id': 'trace-withdraw-approved' },
          user: { userId: 'creator-1', userRole: 'CREATOR' },
          body: {
            commandId: '34343434-3434-4434-8434-343434343434',
            expectedRevision: 2,
            expectedCatalogRevision: 5,
            reason: 'Withdrawing previously approved resource',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.status).toBe('WITHDRAWN');
      expect(prisma.roadmapCatalogState.update).toHaveBeenCalled();
    });
  });

  describe('Admin Review Item Mapping (POST /api/admin/roadmap-mappings/:id/review)', () => {
    it('blocks self-review with 403 FORBIDDEN_SELF_REVIEW if admin is creator or editor', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        creatorId: 'admin-author',
        editorIds: ['admin-author', 'collaborator-1'],
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        status: 'PROPOSED',
        revision: 1,
      });

      const { response, state } = responseRecorder();
      await controller.reviewProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-review-self' },
          user: { userId: 'admin-author', userRole: 'ADMIN' },
          body: {
            commandId: '56565656-5656-4656-8656-565656565656',
            expectedRevision: 1,
            expectedCatalogRevision: 5,
            decision: 'APPROVE',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(403);
      expect(state.body.message).toContain('FORBIDDEN_SELF_REVIEW');
      expect(prisma.knowledgeResourceMapping.update).not.toHaveBeenCalled();
    });

    it('allows independent admin to APPROVE and materializes into canonical draft dataset', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        creatorId: 'creator-1',
        editorIds: ['creator-1'],
        sourceKind: 'LESSON',
        sourceKey: 'source-key-hooks',
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        coverage: 'CONTEXT',
        context: 'Supplemental detailed video explaining useState mechanics.',
        outcomeIds: ['outcome-use-state'],
        additionalValue: 'Visual animation.',
        rightsBasis: 'Original author instructor rights.',
        status: 'PROPOSED',
        revision: 1,
      });

      prisma.courseVersion.findUnique.mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        courseId: 'course-1',
        status: 'PUBLISHED',
        title: 'React Fundamentals',
        language: 'fr',
        level: 'ADVANCED',
        price: 0, // Free course
        versionNumber: 1,
        course: {
          id: 'course-1',
          status: 'PUBLISHED',
          slug: 'react-fundamentals',
          title: 'React Fundamentals',
        },
        sections: [
          {
            id: '22222222-2222-4222-8222-222222222222',
            title: 'Hooks Section',
            lessons: [
              {
                id: '33333333-3333-4333-8333-333333333333',
                title: 'useState Deep Dive',
                type: 'VIDEO',
                isFree: true,
              },
            ],
          },
        ],
      });

      prisma.knowledgeResourceMapping.update.mockResolvedValue({
        id: 'map-1',
        status: 'APPROVED',
        revision: 2,
        reviewedBy: 'independent-admin',
      });

      const { response, state } = responseRecorder();
      await controller.reviewProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-review-approve-success' },
          user: { userId: 'independent-admin', userRole: 'ADMIN' },
          body: {
            commandId: '78787878-7878-4878-8878-787878787878',
            expectedRevision: 1,
            expectedCatalogRevision: 5,
            decision: 'APPROVE',
          },
        } as any,
        response,
      );

      expect(state.status).toBe(200);
      expect(state.body.data.status).toBe('APPROVED');
      expect(prisma.roadmapCatalogState.update).toHaveBeenCalled();
      const materializedDataset = prisma.roadmapCatalogState.update.mock.calls[0][0].data.draftDataset;
      expect(materializedDataset.sources.find((source: any) => source.id === creatorSourceId('source-key-hooks'))).toMatchObject({
        language: 'fr',
      });
      expect(materializedDataset.resources.find((resource: any) => resource.id === creatorResourceId('source-key-hooks'))).toMatchObject({
        language: 'fr',
        level: 'ADVANCED',
      });
      expect(prisma.knowledgeResourceMapping.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'map-1' },
          data: expect.objectContaining({
            status: 'APPROVED',
            reviewedBy: 'independent-admin',
          }),
        }),
      );
    });

    it('requires reason for REQUEST_CHANGES decision', async () => {
      prisma.knowledgeResourceMapping.findUnique.mockResolvedValue({
        id: 'map-1',
        courseId: 'course-1',
        creatorId: 'creator-1',
        editorIds: ['creator-1'],
        targetItemId: 'item-react-hooks',
        targetKind: 'ITEM',
        status: 'PROPOSED',
        revision: 1,
      });

      const { response, state } = responseRecorder();
      await controller.reviewProposal(
        'map-1',
        {
          headers: { 'x-trace-id': 'trace-review-changes-no-reason' },
          user: { userId: 'independent-admin', userRole: 'ADMIN' },
          body: {
            commandId: '90909090-9090-4090-8090-909090909090',
            expectedRevision: 1,
            expectedCatalogRevision: 5,
            decision: 'REQUEST_CHANGES',
            reason: 'bad', // too short
          },
        } as any,
        response,
      );

      expect(state.status).toBe(400);
      expect(state.body.message).toContain('INVALID_REASON');
      expect(prisma.knowledgeResourceMapping.update).not.toHaveBeenCalled();
    });
  });
});
