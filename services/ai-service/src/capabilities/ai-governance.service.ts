import { Injectable } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';

export const governanceFeatureKeys = [
  'learning-assistant', 'career-intelligence', 'creator-assistance', 'image-generation', 'transcription',
] as const;
export type GovernanceFeature = typeof governanceFeatureKeys[number];
const featureSchema = z.object({ enabled: z.boolean() }).strict();
const configSchema = z.object({ features: z.object(Object.fromEntries(
  governanceFeatureKeys.map(key => [key, featureSchema]),
) as Record<GovernanceFeature, typeof featureSchema>).strict() }).strict();
const featurePatchSchema = z.object(Object.fromEntries(governanceFeatureKeys.map(key => [key,
  featureSchema.partial().optional()])) as Record<GovernanceFeature, z.ZodOptional<ReturnType<typeof featureSchema.partial>>>).strict();
export const governancePatchSchema = z.object({
  expectedRevision: z.number().int().nonnegative(), idempotencyKey: z.string().trim().min(1).max(160),
  reason: z.string().trim().min(1).max(500), features: featurePatchSchema,
}).strict().refine(value => Object.values(value.features).some(Boolean));
export type GovernanceConfig = z.infer<typeof configSchema>;
export type GovernancePatch = z.infer<typeof governancePatchSchema>;

export async function lockAiGovernanceRevision(tx: Pick<Prisma.TransactionClient, '$executeRaw'>): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(708281119)`;
}

export class AiGovernanceError extends Error {
  constructor(readonly code: string, readonly status = 409) { super(code); }
}

export function governanceDefaults(): GovernanceConfig {
  return { features: Object.fromEntries(governanceFeatureKeys.map(key => [key, { enabled: true }])) as GovernanceConfig['features'] };
}

function parseConfig(value: unknown): GovernanceConfig {
  const parsed = configSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const defaults = governanceDefaults();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
  const legacy = value as { enabled?: unknown; features?: Record<string, { enabled?: unknown }> };
  const old = legacy.features ?? {};
  const legacyEnabled = legacy.enabled !== false;
  const enabled = (keys: string[]) => legacyEnabled && keys.every(key => old[key]?.enabled !== false);
  return { features: {
    'learning-assistant': { enabled: enabled(['learning-assistant', 'companion-text', 'operator-decision', 'research-advisor', 'research-text']) },
    'career-intelligence': { enabled: enabled(['career-intelligence', 'career-roadmap-generation']) },
    'creator-assistance': { enabled: enabled(['creator-assistance', 'creator-metadata', 'creator-metadata-titles']) },
    'image-generation': { enabled: enabled(['image-generation', 'creator-path-thumbnail']) },
    transcription: { enabled: enabled(['transcription']) },
  } };
}

export function governanceFeatureFor(capability: string): GovernanceFeature | undefined {
  if (['companion-text', 'operator-decision', 'research-text'].includes(capability)) return 'learning-assistant';
  if (['career-intelligence', 'career-roadmap-generation'].includes(capability)) return 'career-intelligence';
  if (['creator-metadata', 'creator-metadata-titles'].includes(capability)) return 'creator-assistance';
  if (capability === 'creator-path-thumbnail') return 'image-generation';
  if (capability === 'transcription') return 'transcription';
  return undefined;
}

@Injectable()
export class AiGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  async read(db: Pick<PrismaService, 'aiGovernanceConfig'> = this.prisma) {
    const row = await db.aiGovernanceConfig.findUnique({ where: { id: 'ai' } });
    return { revision: row?.revision ?? 0, config: row ? parseConfig(row.config) : governanceDefaults(),
      updatedAt: row?.updatedAt?.toISOString() ?? null };
  }

  async isFeatureEnabled(capability: string, db?: Pick<PrismaService, 'aiGovernanceConfig'>): Promise<boolean> {
    const feature = governanceFeatureKeys.includes(capability as GovernanceFeature) ? capability as GovernanceFeature : governanceFeatureFor(capability);
    if (!feature) return true;
    return (await this.read(db)).config.features[feature].enabled;
  }

  async assertEnabled(featureValue: string, db?: Pick<PrismaService, 'aiGovernanceConfig'>): Promise<number> {
    const feature = governanceFeatureKeys.includes(featureValue as GovernanceFeature) ? featureValue as GovernanceFeature : governanceFeatureFor(featureValue);
    if (!feature) throw new AiGovernanceError('AI_FEATURE_UNKNOWN', 422);
    const current = await this.read(db);
    if (!current.config.features[feature].enabled) throw new AiGovernanceError('AI_FEATURE_DISABLED', 503);
    return current.revision;
  }

  async update(actorId: string, raw: unknown, authorize: () => Promise<void>) {
    const mutation = governancePatchSchema.parse(raw);
    const hash = serviceBodyHash(mutation);
    return this.prisma.$transaction(async tx => {
      await lockAiGovernanceRevision(tx);
      const prior = await tx.aiGovernanceRevision.findUnique({ where: { actorId_idempotencyKey: { actorId, idempotencyKey: mutation.idempotencyKey } } });
      if (prior) {
        if (prior.requestHash !== hash) throw new AiGovernanceError('REQUEST_MISMATCH');
        return { revision: prior.revision, config: parseConfig(prior.after), receiptId: prior.id, replayed: true };
      }
      const current = await this.read(tx as unknown as Pick<PrismaService, 'aiGovernanceConfig'>);
      if (current.revision !== mutation.expectedRevision) throw new AiGovernanceError('CONFIGURATION_STALE');
      const config = configSchema.parse({ features: Object.fromEntries(governanceFeatureKeys.map(key => [key,
        { ...current.config.features[key], ...mutation.features[key] }])) });
      await authorize();
      const revision = current.revision + 1;
      await tx.aiGovernanceConfig.upsert({ where: { id: 'ai' },
        create: { id: 'ai', revision, config, updatedBy: actorId }, update: { revision, config, updatedBy: actorId } });
      const receipt = await tx.aiGovernanceRevision.create({ data: { actorId, idempotencyKey: mutation.idempotencyKey,
        requestHash: hash, reason: mutation.reason, revision, before: current.config as Prisma.InputJsonValue, after: config as Prisma.InputJsonValue } });
      return { revision, config, receiptId: receipt.id, replayed: false };
    }, { timeout: 15_000 });
  }
}
