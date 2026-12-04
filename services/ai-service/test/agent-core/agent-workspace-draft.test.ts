import { describe, expect, it, vi } from 'vitest';
import { AgentWorkspaceDraftService } from '../../src/agent-core/agent-workspace-draft.service.js';

function fixture() {
  const state: { row: any; conversationId?: string } = { row: null };
  const draft = {
    findUnique: vi.fn(async () => state.row),
    create: vi.fn(async ({ data }: any) => (state.row = { id: '11111111-1111-4111-8111-111111111111', ...data })),
    update: vi.fn(async ({ data }: any) => (state.row = { ...state.row, ...data,
      ...(data.revision?.increment ? { revision: state.row.revision + data.revision.increment } : {}) })),
  };
  const prisma = { aiWorkspaceDraft: draft, $transaction: vi.fn(async (operation: (tx: any) => Promise<any>) => operation({
    $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1), aiWorkspaceDraft: draft,
    learningCompanionConversation: { findFirst: vi.fn(async ({ where }: any) =>
      state.conversationId === where.id && where.ownerId === actor.userId ? { id: state.conversationId } : null) },
    learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    learningOperatorTask: { findFirst: vi.fn(async () => null) },
    learningOperatorOperation: { findFirst: vi.fn(async () => null) },
  })) };
  return { service: new AgentWorkspaceDraftService(prisma as any), draft, state };
}

const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' };
const initial = { expectedDraftId: null, expectedRevision: 0, requestId: '22222222-2222-4222-8222-222222222222',
  content: { mode: 'OPERATOR' as const, text: 'Learn SQL', selectedSkillRoadmapIds: ['skill.sql'] } };

describe('AgentWorkspaceDraftService', () => {
  it('persists a roadmap-action locator independently of Companion turn recovery', async () => {
    const { service } = fixture();
    const pendingSubmit = { kind: 'ROADMAP_ACTION' as const, requestId: '33333333-3333-4333-8333-333333333333' };
    const saved = await service.save(actor, 'COMPANION', { ...initial,
      content: { mode: 'COMPANION', text: 'Create a roadmap', pendingSubmit } });
    expect(saved.content).toMatchObject({ pendingSubmit });
    await expect(service.get(actor, 'COMPANION')).resolves.toMatchObject({ content: { pendingSubmit } });
  });

  it('round-trips the exact pending roadmap PREPARE body across draft reloads', async () => {
    const { service, state } = fixture();
    const conversationId = '44444444-4444-4444-8444-444444444444';
    state.conversationId = conversationId;
    const command = {
      requestId: '33333333-3333-4333-8333-333333333333',
      expectedRevision: 7,
      goal: 'Create a SQL roadmap',
      operatorConsent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true as const },
    };
    const pendingSubmit = { kind: 'ROADMAP_ACTION' as const, requestId: command.requestId, command };
    await service.save(actor, 'COMPANION', { ...initial, content: { mode: 'COMPANION', text: 'Create a SQL roadmap',
      conversationId, pendingSubmit } });

    await expect(service.get(actor, 'COMPANION')).resolves.toMatchObject({ content: {
      conversationId, pendingSubmit,
    } });
  });

  it('saves idempotently, advances by CAS, and retains a deletion tombstone', async () => {
    const { service, draft } = fixture();
    const created = await service.save(actor, 'OPERATOR', initial);
    await expect(service.save(actor, 'OPERATOR', initial)).resolves.toEqual(created);
    const updated = await service.save(actor, 'OPERATOR', { expectedDraftId: created.id, expectedRevision: created.revision,
      requestId: '33333333-3333-4333-8333-333333333333', content: { ...initial.content, text: 'Learn Python' } });
    expect(updated).toMatchObject({ id: created.id, revision: 2, content: { text: 'Learn Python' } });
    await expect(service.save(actor, 'OPERATOR', initial)).rejects.toMatchObject({ statusCode: 409 });

    const deleted = await service.remove(actor, 'OPERATOR', { expectedDraftId: updated.id, expectedRevision: updated.revision,
      requestId: '44444444-4444-4444-8444-444444444444' });
    expect(deleted).toMatchObject({ id: created.id, revision: 3, content: null });
    await expect(service.save(actor, 'OPERATOR', { expectedDraftId: updated.id, expectedRevision: 2,
      requestId: '55555555-5555-4555-8555-555555555555', content: { ...initial.content, text: 'Late tab' } })).rejects.toMatchObject({ statusCode: 409 });
    expect(draft.create).toHaveBeenCalledTimes(1);
  });

  it('replaces expired drafts with a new identity and rejects old-tab mutations', async () => {
    const { service, state } = fixture();
    const expired = await service.save(actor, 'COMPANION', { ...initial, content: { mode: 'COMPANION', text: 'Question' } });
    state.row.expiresAt = new Date(0);
    await expect(service.get(actor, 'COMPANION')).resolves.toBeNull();
    const fresh = await service.save(actor, 'COMPANION', { ...initial, content: { mode: 'COMPANION', text: 'New question' } });
    expect(fresh.id).not.toBe(expired.id);
    await expect(service.remove(actor, 'COMPANION', { expectedDraftId: expired.id, expectedRevision: expired.revision,
      requestId: '66666666-6666-4666-8666-666666666666' })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('rejects a foreign conversation locator without persisting its draft text', async () => {
    const { service, draft } = fixture();
    await expect(service.save(actor, 'COMPANION', { ...initial, content: { mode: 'COMPANION', text: 'Question',
      conversationId: '33333333-3333-4333-8333-333333333333' } })).rejects.toMatchObject({ statusCode: 404 });
    expect(draft.create).not.toHaveBeenCalled();
  });
});
