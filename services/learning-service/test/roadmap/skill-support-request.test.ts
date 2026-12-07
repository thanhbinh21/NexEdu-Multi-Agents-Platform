import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeSkillSupportLabel } from '@lms/types';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import * as catalogClient from '../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js';

const firstCommand = 'f159aa8a-56e8-4493-844c-ce4736133e56';
const secondCommand = 'f159aa8a-56e8-4493-844c-ce4736133e57';
const thirdCommand = 'f159aa8a-56e8-4493-844c-ce4736133e58';

function setup() {
  const rows: any[] = [];
  const receipts: any[] = [];
  const prisma: any = {
    skillSupportRequest: {
      findFirst: vi.fn(async ({ where }: any) => rows.find(row => (where.ownerId === undefined || row.ownerId === where.ownerId) && (
        where.id ? row.id === where.id
          : where.commandId ? row.commandId === where.commandId
            : where.normalizedLabel ? row.normalizedLabel === where.normalizedLabel
              : where.OR?.some((condition: any) => condition.commandId ? row.commandId === condition.commandId : row.normalizedLabel === condition.normalizedLabel)
      )) ?? null),
      findMany: vi.fn(async ({ where, orderBy, skip = 0, take }: any) => {
        const matchesSearch = (row: any) => !where?.OR || where.OR.some((condition: any) =>
          condition.id ? row.id === condition.id
            : condition.label ? row.label.toLowerCase().includes(condition.label.contains.toLowerCase())
              : condition.ownerId ? row.ownerId.toLowerCase().includes(condition.ownerId.contains.toLowerCase()) : false);
        const result = rows.filter(row => (!where?.ownerId || row.ownerId === where.ownerId)
          && (!where?.status || row.status === where.status) && matchesSearch(row));
        if (orderBy?.[0]?.createdAt) result.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
        else result.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime() || b.id.localeCompare(a.id));
        return result.slice(skip, take === undefined ? undefined : skip + take);
      }),
      count: vi.fn(async ({ where }: any) => rows.filter(row => (!where?.ownerId || row.ownerId === where.ownerId)
        && (!where?.status || row.status === where.status)
        && (!where?.OR || where.OR.some((condition: any) => condition.id ? row.id === condition.id
          : condition.label ? row.label.toLowerCase().includes(condition.label.contains.toLowerCase())
            : condition.ownerId ? row.ownerId.toLowerCase().includes(condition.ownerId.contains.toLowerCase()) : false))).length),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, '0')}`, ...data, createdAt: new Date('2026-10-16T10:00:00.000Z'), updatedAt: new Date('2026-10-16T10:00:00.000Z') };
        rows.push(row);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = rows.find(candidate => candidate.id === where.id && candidate.updatedAt.getTime() === where.updatedAt.getTime());
        if (!row) return { count: 0 };
        Object.assign(row, data, { updatedAt: new Date('2026-10-16T11:00:00.000Z') });
        return { count: 1 };
      }),
    },
    skillSupportRequestCommand: {
      count: vi.fn(async () => receipts.length),
      findUnique: vi.fn(async ({ where }: any) => receipts.find(row => row.ownerId === where.ownerId_commandId.ownerId && row.commandId === where.ownerId_commandId.commandId) ?? null),
      create: vi.fn(async ({ data }: any) => { receipts.push(data); return data; }),
    },
    $executeRaw: vi.fn(async () => 1),
    $transaction: vi.fn(async (callback: any) => callback(prisma)),
  };
  return { service: new PersonalRoadmapService(prisma), prisma, rows, receipts };
}

describe('skill support request lifecycle', () => {
  beforeEach(() => vi.spyOn(catalogClient, 'getPublicRoadmapCatalog').mockResolvedValue({
    dataset: {
      id: 'catalog',
      items: [{ id: 'web.html' }],
      roadmaps: [{ id: 'web', status: 'SUPPORTED', placements: [{ id: 'p-web', itemId: 'web.html' }] }],
      sources: [],
      resources: [],
      itemResourceMappings: [],
    },
  } as any));

  it('deduplicates normalized labels per owner and replays an identical command without retaining source text', async () => {
    const { service, prisma, rows } = setup();
    const input = { commandId: firstCommand, skillLabel: '  Kubernetes   Hardening ' };

    const first = await service.requestSkillSupport('learner-a', input);
    const duplicate = await service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'kubernetes hardening' });
    const replay = await service.requestSkillSupport('learner-a', input);

    expect(first).toMatchObject({ id: '00000000-0000-4000-8000-000000000001', label: 'Kubernetes Hardening', status: 'OPEN' });
    expect(duplicate.id).toBe(first.id);
    expect(replay).toEqual(first);
    expect(rows).toHaveLength(1);
    expect(prisma.skillSupportRequest.create).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(rows[0])).not.toContain('CV');
  });

  it('shares NFKC and Unicode whitespace normalization with the learner', () => {
    expect(normalizeSkillSupportLabel('  Ｓｐｒｉｎｇ\u00a0  Boot  ')).toBe('spring boot');
  });

  it('keeps learner reads owner-scoped and requires Admin role for aggregate triage', async () => {
    const { service, prisma } = setup();
    await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });
    await service.requestSkillSupport('learner-b', { commandId: secondCommand, skillLabel: 'Rust async' });

    await expect(service.getSkillSupportRequests('learner-a')).resolves.toMatchObject([{ label: 'Rust async' }]);
    await expect(service.getSkillSupportRequests('learner-b')).resolves.toMatchObject([{ label: 'Rust async' }]);
    await expect(service.getSkillSupportRequests('')).rejects.toMatchObject({ statusCode: 401 });
    await expect(service.listAdminSkillSupportRequests('learner-a', 'STUDENT')).rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.skillSupportRequest.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { ownerId: 'learner-b' } }));
  });

  it('looks up an owner label even when it is older than the 50-row learner list', async () => {
    const { service } = setup();
    for (let index = 0; index < 60; index++) {
      await service.requestSkillSupport('learner-a', {
        commandId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        skillLabel: `Skill ${index}`,
      });
    }

    await expect(service.getSkillSupportRequestByLabel('learner-a', 'Ｓｋｉｌｌ\u00a0 0'))
      .resolves.toMatchObject({ label: 'Skill 0', status: 'OPEN' });
    await expect(service.getSkillSupportRequestByLabel('learner-b', 'Skill 0')).resolves.toBeNull();
  });

  it('returns stable Admin pages and a total for queues beyond 100 rows', async () => {
    const { service, rows } = setup();
    for (let index = 1; index <= 125; index++) {
      const date = new Date(Date.UTC(2026, 0, index));
      rows.push({ id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, ownerId: 'learner-a',
        label: `Request ${index}`, normalizedLabel: `request ${index}`, status: 'OPEN', createdAt: date, updatedAt: date,
        resolvedCanonicalItemIds: [], adminNote: null });
    }

    const page = await service.listAdminSkillSupportRequests('admin-1', 'ADMIN', { page: 3, pageSize: 50 });
    expect(page).toMatchObject({ total: 125, page: 3, pageSize: 50 });
    expect(page.entries.slice(0, 2).map(entry => entry.label)).toEqual(['Request 101', 'Request 102']);
    const search = await service.listAdminSkillSupportRequests('admin-1', 'ADMIN', { page: 1, pageSize: 50, search: 'request 12' });
    expect(search.total).toBe(7);
    expect(search.entries[0]?.label).toBe('Request 12');
  });

  it('rejects reuse of one command ID with a different skill label', async () => {
    const { service } = setup();
    await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });

    await expect(service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'JavaScript' }))
      .rejects.toMatchObject({ code: 'COMMAND_MISMATCH', statusCode: 409 });
  });

  it('checks the command receipt before a normalized-label match', async () => {
    const { service } = setup();
    await service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'JavaScript' });
    await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });

    await expect(service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'JavaScript' }))
      .rejects.toMatchObject({ code: 'COMMAND_MISMATCH', statusCode: 409 });
  });

  it('persists a receipt when a command deduplicates to an existing label', async () => {
    const { service, rows, receipts } = setup();
    const original = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });
    const deduplicated = await service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'rust async' });

    expect(deduplicated.id).toBe(original.id);
    expect(receipts).toHaveLength(2);
    await expect(service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'JavaScript' }))
      .rejects.toMatchObject({ code: 'COMMAND_MISMATCH', statusCode: 409 });
    expect(rows).toHaveLength(1);
  });

  it('bounds new owner command receipts while always allowing an existing command retry', async () => {
    const { service, prisma } = setup();
    const input = { commandId: firstCommand, skillLabel: 'Rust async' };
    const existing = await service.requestSkillSupport('learner-a', input);
    prisma.skillSupportRequestCommand.count = vi.fn(async () => 100);
    await expect(service.requestSkillSupport('learner-a', input)).resolves.toMatchObject({ id: existing.id });
    await expect(service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'Kotlin async' })).rejects.toMatchObject({ code: 'SUPPORT_REQUEST_LIMIT', statusCode: 429 });
    expect(prisma.skillSupportRequestCommand.count).toHaveBeenCalledWith({ where: { ownerId: 'learner-a', createdAt: { gte: expect.any(Date) } } });
  });

  it('allows Admin resolution only to current public canonical Items', async () => {
    const { service, rows } = setup();
    const request = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'HTML semantics' });

    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, {
      status: 'RESOLVED', resolvedCanonicalItemIds: ['private.placeholder'], expectedUpdatedAt: request.updatedAt,
    })).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE', statusCode: 409 });
    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, {
      status: 'RESOLVED', resolvedCanonicalItemIds: ['web.html'], note: 'Covered in the public roadmap.', expectedUpdatedAt: request.updatedAt,
    })).resolves.toMatchObject({ status: 'RESOLVED', resolvedCanonicalItemIds: ['web.html'] });
    expect(rows[0].ownerId).toBe('learner-a');
    expect(rows[0].adminNote).toBe('Covered in the public roadmap.');
  });

  it('returns not found for cross-owner mutation and invalid Admin identity', async () => {
    const { service } = setup();
    const request = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });

    await expect(service.triageSkillSupportRequest('learner-a', 'STUDENT', request.id, { status: 'CLOSED', expectedUpdatedAt: request.updatedAt })).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', '00000000-0000-4000-8000-999999999999', { status: 'CLOSED', expectedUpdatedAt: request.updatedAt })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects empty and retired resolutions and requires an expected timestamp', async () => {
    const { service } = setup();
    const request = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'HTML semantics' });

    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, {
      status: 'RESOLVED', resolvedCanonicalItemIds: [], expectedUpdatedAt: request.updatedAt,
    })).rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, {
      status: 'RESOLVED', resolvedCanonicalItemIds: ['retired.item'], expectedUpdatedAt: request.updatedAt,
    })).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE', statusCode: 409 });
    await expect(service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, { status: 'CLOSED' }))
      .rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
  });

  it('uses compare-and-swap so concurrent Admin triage cannot overwrite a newer decision', async () => {
    const { service, rows } = setup();
    const request = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'HTML semantics' });
    const expectedUpdatedAt = request.updatedAt;

    const outcomes = await Promise.allSettled([
      service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, { status: 'CLOSED', expectedUpdatedAt }),
      service.triageSkillSupportRequest('admin-2', 'ADMIN', request.id, { status: 'RESOLVED', resolvedCanonicalItemIds: ['web.html'], expectedUpdatedAt }),
    ]);

    expect(outcomes.filter(outcome => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter(outcome => outcome.status === 'rejected')).toMatchObject([{ reason: { code: 'SUPPORT_REQUEST_CONFLICT', statusCode: 409 } }]);
    expect(['CLOSED', 'RESOLVED']).toContain(rows[0].status);
    expect(rows[0].status === 'RESOLVED' ? rows[0].resolvedCanonicalItemIds : []).toEqual(rows[0].status === 'RESOLVED' ? ['web.html'] : []);
  });

  it('returns CLOSED on duplicate requests and command replay instead of implying OPEN', async () => {
    const { service } = setup();
    const request = await service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' });
    await service.triageSkillSupportRequest('admin-1', 'ADMIN', request.id, { status: 'CLOSED', expectedUpdatedAt: request.updatedAt });

    await expect(service.requestSkillSupport('learner-a', { commandId: secondCommand, skillLabel: 'Ｒｕｓｔ\u00a0 async' }))
      .resolves.toMatchObject({ id: request.id, status: 'CLOSED' });
    await expect(service.requestSkillSupport('learner-a', { commandId: firstCommand, skillLabel: 'Rust async' }))
      .resolves.toMatchObject({ id: request.id, status: 'CLOSED' });
  });
});
