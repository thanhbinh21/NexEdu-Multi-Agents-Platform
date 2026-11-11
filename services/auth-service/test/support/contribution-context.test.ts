import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { hashEvidence } from '@lms/nestjs-common';
import type { ContributionSupportContext, ContributionSupportEvidence } from '@lms/types';
import { SupportService } from '../../src/support/support.service';
import { AdminService } from '../../src/admin/admin.service';

const context: ContributionSupportContext = {
  packVersionId: 'pack-version-1',
  unitId: 'unit-1',
  classification: 'CONTENT_CORRECTION',
};

function ownerEvidence(overrides: Partial<ContributionSupportEvidence> = {}): ContributionSupportEvidence {
  return {
    packVersionId: context.packVersionId,
    packKey: 'creator-http-notes',
    version: 2,
    title: 'HTTP response walkthrough',
    status: 'PUBLISHED',
    updatedAt: '2026-10-04T10:00:00.000Z',
    unitId: context.unitId,
    unitKey: 'HTTP-RESPONSE',
    unitTitle: 'Response status and body',
    author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator' },
    metadata: {
      schemaVersion: 1,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator' },
      scopeSummary: 'A second explanation of the same exact Foundation Unit.',
      rights: {
        basis: 'ORIGINAL_CREATOR_CONTENT',
        evidenceReference: 'creator-authored-source-1',
        hostingGranted: true,
        retainPublishedVersions: true,
        maintenanceAllowed: true,
        terms: 'Host this published contribution and retain its immutable revision.',
      },
      relations: [{
        kind: 'ALTERNATIVE_EXPLANATION',
        foundationPackVersionId: 'foundation-v6',
        foundationUnitId: 'foundation-unit-1',
        rationale: 'Offers a different worked explanation for the exact supported Unit.',
      }],
    },
    contentHash: 'a'.repeat(64),
    contentAvailable: true,
    ...overrides,
  };
}

function responseFor(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, code: status, data }), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeServices() {
  const state: { ticket: any | null } = { ticket: null };
  const prisma: any = {
    user: {
      findUnique: vi.fn().mockImplementation(async ({ where }: any) => where.id === 'admin-1'
        ? { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' }
        : { id: 'learner-1', role: 'STUDENT', status: 'ACTIVE' }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) },
    supportTicket: {
      create: vi.fn().mockImplementation(async ({ data }: any) => {
        const createdEvent = data.caseEvents.create;
        state.ticket = {
          id: 'ticket-1',
          ...data,
          status: 'OPEN',
          priority: data.priority || 'NORMAL',
          caseVersion: 1,
          replies: [],
          caseEvents: [{ id: 'case-created-1', ...createdEvent }],
        };
        return state.ticket;
      }),
      findUnique: vi.fn().mockImplementation(async () => state.ticket ? { ...state.ticket } : null),
      findUniqueOrThrow: vi.fn().mockImplementation(async () => state.ticket ? { ...state.ticket } : null),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
        if (!state.ticket || state.ticket.id !== where.id || state.ticket.caseVersion !== where.caseVersion) return { count: 0 };
        if (where.status && state.ticket.status !== where.status) return { count: 0 };
        for (const [key, value] of Object.entries(data)) {
          if (key === 'caseVersion') state.ticket.caseVersion += (value as any).increment;
          else state.ticket[key] = value;
        }
        return { count: 1 };
      }),
      update: vi.fn().mockImplementation(async ({ where, data }: any) => {
        if (!state.ticket || state.ticket.id !== where.id) throw new Error('Ticket not found');
        for (const [key, value] of Object.entries(data)) {
          if (key === 'caseVersion') state.ticket.caseVersion += (value as any).increment;
          else state.ticket[key] = value;
        }
        return { ...state.ticket, replies: [...state.ticket.replies], caseEvents: [...state.ticket.caseEvents] };
      }),
      count: vi.fn().mockResolvedValue(1),
    },
    supportTicketReply: {
      create: vi.fn().mockImplementation(async ({ data }: any) => {
        const reply = { id: `reply-${state.ticket.replies.length + 1}`, ...data, createdAt: new Date() };
        state.ticket.replies.push(reply);
        return reply;
      }),
      findFirst: vi.fn().mockImplementation(async ({ where }: any) =>
        state.ticket?.replies.find((reply: any) => reply.ticketId === where.ticketId && reply.authorRole === where.authorRole) ?? null),
    },
    supportCaseEvent: {
      create: vi.fn().mockImplementation(async ({ data }: any) => {
        const event = { id: `case-event-${state.ticket.caseEvents.length + 1}`, ...data };
        state.ticket.caseEvents.push(event);
        return event;
      }),
    },
    notificationOutbox: { upsert: vi.fn().mockResolvedValue({}) },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (operation: any) => operation(prisma));
  const support = new SupportService(prisma);
  return {
    prisma,
    state,
    support,
    admin: new AdminService(prisma, support),
  };
}

function mockCourseEvidence(data: ContributionSupportEvidence) {
  const fetchMock = vi.fn().mockResolvedValue(responseFor(data));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function createContributionCase(
  support: SupportService,
  data: ContributionSupportEvidence = ownerEvidence(),
) {
  mockCourseEvidence(data);
  return support.create({
    subject: 'Report a contribution correction',
    description: 'The exact contribution revision contains a response example that needs correction.',
    category: 'COURSE',
    contributionContext: context,
  }, 'learner-1', 'trace-create-contribution-case');
}

async function expectHttpStatus(operation: Promise<unknown>, status: number) {
  await expect(operation).rejects.toSatisfy(
    (error) => error instanceof HttpException && error.getStatus() === status,
  );
}

describe('Auth contribution Support context', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('rejects extra context fields and mixed Course or Order references before any owner or case write', async () => {
    const { prisma, support } = makeServices();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const body = {
      subject: 'Report a contribution correction',
      description: 'The exact contribution revision contains a response example that needs correction.',
      contributionContext: { ...context, claimedAuthorId: 'attacker' },
    };

    await expectHttpStatus(support.create(body, 'learner-1', 'trace-extra-field'), 400);
    await expectHttpStatus(support.create({ ...body, contributionContext: context, courseId: 'course-1' }, 'learner-1', 'trace-mixed-context'), 400);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it('allows only the recorded Creator to open a Creator-exit case', async () => {
    const { prisma, support } = makeServices();
    const fetchMock = mockCourseEvidence(ownerEvidence({ author: { kind: 'CREATOR', id: 'creator-2', displayName: 'Other Creator' } }));

    await expectHttpStatus(support.create({
      subject: 'Request Creator exit',
      description: 'I need the platform to process the exit of this contribution.',
      contributionContext: { ...context, classification: 'CREATOR_EXIT' },
    }, 'learner-1', 'trace-foreign-exit'), 403);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it.each([
    ['missing author', ownerEvidence({ author: null })],
    ['missing revision hash', ownerEvidence({ contentHash: null })],
    ['different pack revision', ownerEvidence({ packVersionId: 'another-pack-version' })],
    ['different Unit', ownerEvidence({ unitId: 'another-unit' })],
  ])('refuses owner evidence with %s', async (_label, evidence) => {
    const { prisma, support } = makeServices();
    mockCourseEvidence(evidence);

    await expectHttpStatus(support.create({
      subject: 'Report a contribution correction',
      description: 'The exact contribution revision contains a response example that needs correction.',
      contributionContext: context,
    }, 'learner-1', 'trace-invalid-owner-evidence'), 409);

    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it('rejects malformed owner rights or relation snapshots before storing the report', async () => {
    const { prisma, support } = makeServices();
    const malformed = ownerEvidence({ metadata: {
      ...ownerEvidence().metadata!,
      rights: { ...ownerEvidence().metadata!.rights, hostingGranted: 'yes' as unknown as boolean },
    } });
    mockCourseEvidence(malformed);

    await expectHttpStatus(support.create({
      subject: 'Report a contribution rights concern',
      description: 'The exact contribution revision needs its license and hosting grant checked.',
      contributionContext: { ...context, classification: 'RIGHTS_DISPUTE' },
    }, 'learner-1', 'trace-malformed-owner-metadata'), 503);

    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it('refuses an owner response that includes contribution body or private editorial fields', async () => {
    const { prisma, support } = makeServices();
    const responseWithPrivateFields = {
      ...ownerEvidence(),
      body: 'PRIVATE_CONTRIBUTION_BODY',
      internalReview: { note: 'PRIVATE_EDITORIAL_NOTE' },
    };
    mockCourseEvidence(responseWithPrivateFields as unknown as ContributionSupportEvidence);

    await expectHttpStatus(support.create({
      subject: 'Report a contribution rights concern',
      description: 'Please review the exact contribution rights and attribution.',
      contributionContext: { ...context, classification: 'RIGHTS_DISPUTE' },
    }, 'learner-1', 'trace-private-owner-response'), 503);

    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it('keeps a contribution report unwritten when the Course owner is unavailable', async () => {
    const { prisma, support } = makeServices();
    const fetchMock = vi.fn().mockRejectedValue(new Error('owner unavailable'));
    vi.stubGlobal('fetch', fetchMock);

    await expectHttpStatus(support.create({
      subject: 'Report a contribution correction',
      description: 'The exact contribution revision contains a response example that needs correction.',
      contributionContext: context,
    }, 'learner-1', 'trace-owner-outage'), 503);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prisma.supportTicket.create).not.toHaveBeenCalled();
  });

  it('persists the exact typed owner snapshot and matching Auth evidence hashes on case creation', async () => {
    const { prisma, support, state } = makeServices();
    const evidence = ownerEvidence();
    const fetchMock = mockCourseEvidence(evidence);

    await support.create({
      subject: 'Report a contribution correction',
      description: 'The exact contribution revision contains a response example that needs correction.',
      category: 'COURSE',
      contributionContext: context,
    }, 'learner-1', 'trace-create-contribution-case');

    const createArgs = prisma.supportTicket.create.mock.calls[0][0];
    const caseEvent = createArgs.data.caseEvents.create;
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(new URL(String(fetchMock.mock.calls[0][0])).pathname).toBe('/internal/contribution-pack-versions/pack-version-1/support-evidence');
    expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.get('unitId')).toBe('unit-1');
    expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.get('userId')).toBe('learner-1');
    expect(createArgs.data).toMatchObject({ userId: 'learner-1', contextEvidenceHash: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(caseEvent).toMatchObject({
      eventType: 'CASE_CREATED',
      actorId: 'learner-1',
      evidenceHash: createArgs.data.contextEvidenceHash,
      metadata: { contributionContext: context, contributionEvidence: evidence },
    });
    expect(caseEvent.metadata.contributionEvidence).not.toHaveProperty('body');
    expect(caseEvent.metadata.contributionEvidence).not.toHaveProperty('privateReviewNote');
    expect(caseEvent.metadata.contributionEvidence).toMatchObject({
      metadata: {
        author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator' },
        rights: { basis: 'ORIGINAL_CREATOR_CONTENT', hostingGranted: true, retainPublishedVersions: true },
        relations: [{ kind: 'ALTERNATIVE_EXPLANATION', foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-unit-1' }],
      },
      contentHash: 'a'.repeat(64),
    });
    expect(state.ticket.contextEvidenceHash).toBe(caseEvent.evidenceHash);
  });

  it('blocks terminal disposition when the exact contribution facts changed since case creation', async () => {
    const { prisma, support, admin } = makeServices();
    await createContributionCase(support);
    const changed = ownerEvidence({ status: 'WITHDRAWN', updatedAt: '2026-10-04T11:00:00.000Z', contentAvailable: false });
    const fetchMock = mockCourseEvidence(changed);

    await expectHttpStatus(admin.updateSupportTicket('ticket-1', {
      status: 'CLOSED',
      expectedCaseVersion: 1,
      reason: 'Reviewed the exact revision before closing this report',
    }, 'admin-1', 'trace-stale-terminal'), 409);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(prisma.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prisma.supportCaseEvent.create).not.toHaveBeenCalled();
  });

  it('refreshes changed facts as a reasoned CAS event before allowing a terminal decision on the refreshed hash', async () => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);
    const refreshedEvidence = ownerEvidence({ status: 'WITHDRAWN', updatedAt: '2026-10-04T11:00:00.000Z', contentAvailable: false });
    let fetchMock = mockCourseEvidence(refreshedEvidence);

    await admin.updateSupportTicket('ticket-1', {
      refreshContributionContext: true,
      expectedCaseVersion: 1,
      reason: 'Rechecked the exact version after its lifecycle changed',
    }, 'admin-1', 'trace-refresh-context');

    const refreshEvent = state.ticket.caseEvents.at(-1);
    expect(prisma.supportTicket.updateMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { id: 'ticket-1', caseVersion: 1 },
      data: expect.objectContaining({ status: 'OPEN', priority: 'NORMAL', caseVersion: { increment: 1 }, contextEvidenceHash: expect.any(String) }),
    }));
    expect(state.ticket).toMatchObject({ status: 'OPEN', priority: 'NORMAL', caseVersion: 2, contextEvidenceHash: refreshEvent.metadata.contributionEvidenceHash });
    expect(refreshEvent).toMatchObject({
      eventType: 'CONTRIBUTION_CONTEXT_REVERIFIED',
      reason: 'Rechecked the exact version after its lifecycle changed',
      metadata: { contributionContext: context, contributionEvidence: refreshedEvidence },
    });
    expect(fetchMock).toHaveBeenCalledOnce();

    fetchMock = mockCourseEvidence(refreshedEvidence);
    await admin.replySupportTicket('ticket-1', {
      message: 'The exact revised contribution has been reviewed with the requester.',
    }, 'admin-1', 'trace-admin-reply-before-close');
    await admin.updateSupportTicket('ticket-1', {
      status: 'CLOSED',
      expectedCaseVersion: 3,
      reason: 'Reviewed the refreshed exact revision and recorded disposition',
    }, 'admin-1', 'trace-close-refreshed-context');

    const closeEvent = state.ticket.caseEvents.at(-1);
    expect(state.ticket).toMatchObject({ status: 'CLOSED', caseVersion: 4, contextEvidenceHash: refreshEvent.metadata.contributionEvidenceHash });
    expect(closeEvent).toMatchObject({
      eventType: 'STATUS_CHANGED',
      metadata: { contributionEvidenceHash: refreshEvent.metadata.contributionEvidenceHash, contributionEvidence: refreshedEvidence },
    });
    expect(prisma.notificationOutbox.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notificationOutbox.upsert).toHaveBeenCalledWith({
      where: { eventId: 'support-disposition:ticket-1:4' },
      create: expect.objectContaining({
        recipientUserId: 'learner-1',
        recipientRole: null,
        type: 'SUPPORT_CASE_UPDATED',
        sourceService: 'auth-service',
        sourceResourceType: 'SUPPORT_TICKET',
        sourceResourceId: 'ticket-1',
        traceId: 'trace-close-refreshed-context',
        metadata: {
          ticketId: 'ticket-1',
          route: '/support/ticket-1',
          caseVersion: 4,
          packVersionId: 'pack-version-1',
          unitId: 'unit-1',
          contentHash: 'a'.repeat(64),
          status: 'CLOSED',
        },
      }),
      update: {},
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(prisma.supportTicket.updateMany).toHaveBeenNthCalledWith(3, expect.objectContaining({
      where: { id: 'ticket-1', caseVersion: 3 },
      data: expect.objectContaining({ status: 'CLOSED', caseVersion: { increment: 1 } }),
    }));
    expect(state.ticket.caseEvents[0].eventType).toBe('CASE_CREATED');
    expect(state.ticket.caseEvents).toHaveLength(4);
  });

  it('fails closed when stored contribution context on case creation is malformed', async () => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);
    state.ticket.caseEvents[0].metadata.contributionContext = {
      ...context,
      classification: 'TECH_NEWS',
    };
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expectHttpStatus(admin.updateSupportTicket('ticket-1', {
      status: 'CLOSED',
      expectedCaseVersion: 1,
      reason: 'Reviewed the stored contribution report context',
    }, 'admin-1', 'trace-malformed-stored-context'), 409);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prisma.supportCaseEvent.create).not.toHaveBeenCalled();
    expect(prisma.notificationOutbox.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['Learner Support reply', async (support: SupportService) => support.reply('ticket-1', { message: 'More detail about the exact revision.' }, 'learner-1', 'LEARNER', 'trace-learner-reply-race')],
    ['Admin Support reply', async (_support: SupportService, admin: AdminService) => admin.replySupportTicket('ticket-1', { message: 'We are reviewing the exact revision.' }, 'admin-1', 'trace-admin-reply-race')],
  ])('does not append an %s after a concurrent close wins', async (_label, replyOperation) => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);
    prisma.$transaction.mockImplementationOnce(async (operation: any) => {
      state.ticket.status = 'CLOSED';
      state.ticket.caseVersion += 1;
      return operation(prisma);
    });

    await expectHttpStatus(replyOperation(support, admin), 409);

    expect(state.ticket).toMatchObject({ status: 'CLOSED', caseVersion: 2 });
    expect(prisma.supportTicketReply.create).not.toHaveBeenCalled();
    expect(prisma.supportCaseEvent.create).not.toHaveBeenCalled();
    expect(prisma.notificationOutbox.upsert).not.toHaveBeenCalled();
  });

  it('increments the case version for a Learner reply so an inspected disposition becomes stale', async () => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);

    const reply = await support.reply('ticket-1', { message: 'The exact contribution still needs correction.' }, 'learner-1', 'LEARNER', 'trace-learner-reply-version');

    expect(reply.data.caseVersion).toBe(2);
    expect(state.ticket.caseVersion).toBe(2);
    const eventCountAfterReply = prisma.supportCaseEvent.create.mock.calls.length;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expectHttpStatus(admin.updateSupportTicket('ticket-1', {
      status: 'CLOSED',
      expectedCaseVersion: 1,
      reason: 'Reviewed the exact contribution evidence before disposition',
    }, 'admin-1', 'trace-before-reply-stale'), 409);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.supportTicket.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.supportTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'ticket-1', caseVersion: 1, status: 'OPEN' } }));
    expect(prisma.supportCaseEvent.create).toHaveBeenCalledTimes(eventCountAfterReply);
  });

  it('increments the case version for an Admin reply even when status is already in progress', async () => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);
    state.ticket.status = 'IN_PROGRESS';

    const reply = await admin.replySupportTicket('ticket-1', { message: 'We are reviewing the exact contribution evidence.' }, 'admin-1', 'trace-admin-reply-version');

    expect(reply.data.caseVersion).toBe(2);
    expect(state.ticket).toMatchObject({ status: 'IN_PROGRESS', caseVersion: 2 });
    expect(prisma.supportTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'ticket-1', caseVersion: 1, status: 'IN_PROGRESS' },
      data: expect.objectContaining({ caseVersion: { increment: 1 } }),
    }));
  });

  it.each([
    ['missing the inspected case version', { status: 'CLOSED', reason: 'Reviewed exact revision and recorded decision' }],
    ['missing the review reason', { status: 'CLOSED', expectedCaseVersion: 1 }],
  ])('requires both a current case version and reason before %s', async (_label, body) => {
    const { prisma, support, admin } = makeServices();
    await createContributionCase(support);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expectHttpStatus(admin.updateSupportTicket('ticket-1', body, 'admin-1', 'trace-incomplete-disposition'), 400);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.supportTicket.updateMany).not.toHaveBeenCalled();
    expect(prisma.supportCaseEvent.create).not.toHaveBeenCalled();
  });

  it('does not commit a refreshed owner snapshot when the case compare-and-swap loses a race', async () => {
    const { prisma, support, admin, state } = makeServices();
    await createContributionCase(support);
    const beforeHash = state.ticket.contextEvidenceHash;
    mockCourseEvidence(ownerEvidence({ status: 'WITHDRAWN', updatedAt: '2026-10-04T11:00:00.000Z', contentAvailable: false }));
    prisma.supportTicket.updateMany.mockResolvedValueOnce({ count: 0 });

    await expectHttpStatus(admin.updateSupportTicket('ticket-1', {
      refreshContributionContext: true,
      expectedCaseVersion: 1,
      reason: 'Rechecked the exact version after its lifecycle changed',
    }, 'admin-1', 'trace-refresh-cas-race'), 409);

    expect(state.ticket.contextEvidenceHash).toBe(beforeHash);
    expect(prisma.supportCaseEvent.create).not.toHaveBeenCalled();
  });
});
