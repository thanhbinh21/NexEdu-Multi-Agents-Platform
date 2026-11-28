import { describe, expect, it, vi } from 'vitest';
import { AiGovernanceService, governanceDefaults, governancePatchSchema } from '../../src/capabilities/ai-governance.service.js';

describe('AI feature governance', () => {
  it('exposes exactly the three product feature groups', () => {
    expect(Object.keys(governanceDefaults().features)).toEqual(['learning-assistant', 'career-intelligence', 'research-advisor']);
    expect(governancePatchSchema.safeParse({ expectedRevision: 0, idempotencyKey: 'fix', reason: 'maintenance',
      features: { 'research-advisor': { enabled: false } } }).success).toBe(true);
    expect(governancePatchSchema.safeParse({ expectedRevision: 0, idempotencyKey: 'fix', reason: 'maintenance',
      enabled: false, features: {} }).success).toBe(false);
  });

  it('maps legacy global-off to all groups off, then permits an individual group to be re-enabled', async () => {
    const legacy = { enabled: false, features: { 'companion-text': { enabled: true }, 'operator-decision': { enabled: true },
      'career-intelligence': { enabled: true }, 'career-roadmap-generation': { enabled: true }, 'research-text': { enabled: true } } };
    const row = { revision: 2, config: legacy, updatedAt: new Date() };
    const tx = { $executeRaw: vi.fn(), aiGovernanceConfig: { findUnique: vi.fn().mockResolvedValue(row), upsert: vi.fn() },
      aiGovernanceRevision: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockImplementation(({ data }) => ({ id: 'receipt', ...data })) } };
    const service = new AiGovernanceService({ aiGovernanceConfig: tx.aiGovernanceConfig,
      $transaction: (fn: (db: unknown) => unknown) => fn(tx) } as never);
    expect((await service.read()).config.features).toEqual({ 'learning-assistant': { enabled: false },
      'career-intelligence': { enabled: false }, 'research-advisor': { enabled: false } });
    const result = await service.update('admin', { expectedRevision: 2, idempotencyKey: 'enable-research', reason: 'Restore Research',
      features: { 'research-advisor': { enabled: true } } }, async () => {});
    expect(result.config.features['research-advisor'].enabled).toBe(true);
    expect(result.config.features['learning-assistant'].enabled).toBe(false);
  });

  it('checks the group feature for every mapped capability and preserves active work when disabled', async () => {
    const config = { features: { ...governanceDefaults().features, 'research-advisor': { enabled: false } } };
    const read = vi.fn().mockResolvedValue({ revision: 4, config });
    const service = new AiGovernanceService({ aiGovernanceConfig: { findUnique: read } } as never);
    await expect(service.assertEnabled('research-text')).rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED', status: 503 });
    await expect(service.assertEnabled('career-intelligence')).resolves.toBe(4);
    expect(await service.isFeatureEnabled('research-text')).toBe(false);
  });

  it('rejects stale edits before proof consumption or writes', async () => {
    const tx = { $executeRaw: vi.fn(), aiGovernanceConfig: { findUnique: vi.fn().mockResolvedValue({ revision: 3, config: governanceDefaults() }) },
      aiGovernanceRevision: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() } };
    const authorize = vi.fn();
    const service = new AiGovernanceService({ $transaction: (fn: (db: unknown) => unknown) => fn(tx) } as never);
    await expect(service.update('admin', { expectedRevision: 1, idempotencyKey: 'disable', reason: 'Maintenance',
      features: { 'learning-assistant': { enabled: false } } }, authorize)).rejects.toThrow('CONFIGURATION_STALE');
    expect(authorize).not.toHaveBeenCalled();
    expect(tx.aiGovernanceRevision.create).not.toHaveBeenCalled();
  });

  it('replays an exact receipt without consuming another proof or changing config twice', async () => {
    const tx = { $executeRaw: vi.fn(), aiGovernanceConfig: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
      aiGovernanceRevision: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockImplementation(({ data }) => ({ id: 'receipt', ...data })) } };
    const authorize = vi.fn();
    const service = new AiGovernanceService({ $transaction: (fn: (db: unknown) => unknown) => fn(tx) } as never);
    const patch = { expectedRevision: 0, idempotencyKey: 'disable', reason: 'Maintenance',
      features: { 'learning-assistant': { enabled: false } } };
    expect((await service.update('admin', patch, authorize)).config.features['learning-assistant'].enabled).toBe(false);
    tx.aiGovernanceRevision.findUnique.mockResolvedValue(tx.aiGovernanceRevision.create.mock.results[0]!.value);
    expect((await service.update('admin', patch, authorize)).replayed).toBe(true);
    expect(tx.aiGovernanceConfig.upsert).toHaveBeenCalledTimes(1);
    expect(authorize).toHaveBeenCalledTimes(1);
    await expect(service.update('admin', { ...patch, reason: 'Different' }, authorize)).rejects.toThrow('REQUEST_MISMATCH');
  });
});
