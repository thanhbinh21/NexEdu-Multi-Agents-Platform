import { describe, expect, it, vi } from 'vitest';
import { AiGovernanceService, governanceDefaults, governancePatchSchema } from '../../src/capabilities/ai-governance.service.js';

describe('AI feature governance', () => {
  it('exposes only the five active product feature groups', () => {
    expect(Object.keys(governanceDefaults().features)).toEqual([
      'learning-assistant', 'career-intelligence', 'creator-assistance', 'image-generation', 'transcription',
    ]);
    expect(governancePatchSchema.safeParse({ expectedRevision: 0, idempotencyKey: 'fix', reason: 'maintenance',
      features: { transcription: { enabled: false } } }).success).toBe(true);
    expect(governancePatchSchema.safeParse({ expectedRevision: 0, idempotencyKey: 'fix', reason: 'maintenance',
      enabled: false, features: {} }).success).toBe(false);
  });

  it('maps legacy states into the current groups and permits re-enabling one group', async () => {
    const legacy = { enabled: false, features: { 'companion-text': { enabled: true }, 'operator-decision': { enabled: true },
      'career-intelligence': { enabled: true }, 'career-roadmap-generation': { enabled: true }, 'research-text': { enabled: true } } };
    const row = { revision: 2, config: legacy, updatedAt: new Date() };
    const tx = { $executeRaw: vi.fn(), aiGovernanceConfig: { findUnique: vi.fn().mockResolvedValue(row), upsert: vi.fn() },
      aiGovernanceRevision: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockImplementation(({ data }) => ({ id: 'receipt', ...data })) } };
    const service = new AiGovernanceService({ aiGovernanceConfig: tx.aiGovernanceConfig,
      $transaction: (fn: (db: unknown) => unknown) => fn(tx) } as never);
    expect((await service.read()).config.features).toEqual({ 'learning-assistant': { enabled: false },
      'career-intelligence': { enabled: false }, 'creator-assistance': { enabled: false },
      'image-generation': { enabled: false }, transcription: { enabled: false } });
    const result = await service.update('admin', { expectedRevision: 2, idempotencyKey: 'enable-image', reason: 'Restore image generation',
      features: { 'image-generation': { enabled: true } } }, async () => {});
    expect(result.config.features['image-generation'].enabled).toBe(true);
    expect(result.config.features['learning-assistant'].enabled).toBe(false);
  });

  it('preserves a previous Research Advisor pause as the NexEdu AI / Multi-Agent pause', async () => {
    const row = { revision: 5, config: { features: { 'learning-assistant': { enabled: true },
      'career-intelligence': { enabled: true }, 'research-advisor': { enabled: false } } }, updatedAt: new Date() };
    const service = new AiGovernanceService({ aiGovernanceConfig: { findUnique: vi.fn().mockResolvedValue(row) } } as never);

    const { config } = await service.read();

    expect(config.features['learning-assistant'].enabled).toBe(false);
    expect(config.features['career-intelligence'].enabled).toBe(true);
    expect(config.features.transcription.enabled).toBe(true);
  });

  it('maps active AI capabilities to their controls and leaves disabled draft assistance unmapped', async () => {
    const { governanceFeatureFor } = await import('../../src/capabilities/ai-governance.service.js');
    expect(governanceFeatureFor('companion-text')).toBe('learning-assistant');
    expect(governanceFeatureFor('operator-decision')).toBe('learning-assistant');
    expect(governanceFeatureFor('research-text')).toBe('learning-assistant');
    expect(governanceFeatureFor('career-roadmap-generation')).toBe('career-intelligence');
    expect(governanceFeatureFor('creator-metadata')).toBe('creator-assistance');
    expect(governanceFeatureFor('creator-metadata-titles')).toBe('creator-assistance');
    expect(governanceFeatureFor('creator-path-thumbnail')).toBe('image-generation');
    expect(governanceFeatureFor('transcription')).toBe('transcription');
    expect(governanceFeatureFor('draft-assistance')).toBeUndefined();
  });

  it('blocks new requests in a disabled group while leaving other active groups available', async () => {
    const config = { features: { ...governanceDefaults().features, 'learning-assistant': { enabled: false } } };
    const read = vi.fn().mockResolvedValue({ revision: 4, config });
    const service = new AiGovernanceService({ aiGovernanceConfig: { findUnique: read } } as never);
    await expect(service.assertEnabled('research-text')).rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED', status: 503 });
    await expect(service.assertEnabled('career-intelligence')).resolves.toBe(4);
    await expect(service.assertEnabled('creator-path-thumbnail')).resolves.toBe(4);
    expect(await service.isFeatureEnabled('transcription')).toBe(true);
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
