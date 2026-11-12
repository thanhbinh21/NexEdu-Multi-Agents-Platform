import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import type { CreatorResourceManifest, PersonalPathCreatorItem, PersonalPathItem, PersonalPathKnowledgeItem, PersonalPathSnapshot, SavePersonalPathInput } from '@lms/types';
import { validatePersonalPathSaveInput } from '@lms/types';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { getCatalogSelectionSnapshot, getCreatorResourceManifest, getGoalLearningPackVersionSnapshot, type GoalLearningPackVersionSnapshot } from '../../../infrastructure/clients/course-client.js';

export type PersonalPathPlan = {
  id: string;
  userId: string;
  goalId: string;
  status: string;
  catalogSelection: unknown;
  personalPath: unknown;
  personalPathRevision: number;
};

type PersonalPathDisplay = Record<string, { title: string; sourceTitle?: string }>;
type PracticeAttemptProjection = { id: string; packVersionId: string; unitId: string; practiceKey: string; isCorrect: boolean; attemptedAt: Date };
type ProjectedSelfPractice = { attempted: number; total: number | null; needsRevisit: boolean; completed: boolean; historyCount: number };
type ProjectedPathItem = PersonalPathItem & {
  title: string;
  sourceTitle?: string;
  sourceModuleTitle?: string;
  availability: 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN';
  access?: 'AVAILABLE' | 'LOCKED' | 'UNKNOWN';
  reason: string | null;
  estimatedMinutes?: number | null;
  missingPrerequisites?: string[];
  creator?: {
    courseSlug: string;
    courseTitle: string;
    courseVersionNumber: number;
    price: number;
    accessRequirement: 'FREE' | 'ENROLLMENT_REQUIRED';
    resourceKind?: 'FILE' | 'CODE' | 'LINK';
    resourceSummary?: string | null;
  };
  resourceHref?: string;
  publicCourseHref?: string;
  selfPractice: ProjectedSelfPractice | null;
};

export class PersonalPathError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
    this.name = 'PersonalPathError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function selection(value: unknown): Record<string, unknown> | null {
  return isRecord(value) && value.schemaVersion === 1 && typeof value.catalogVersionId === 'string'
    && typeof value.compositionHash === 'string' && typeof value.title === 'string'
    && (value.mode === 'KNOWLEDGE' || value.mode === 'INTERVIEW') && Array.isArray(value.modules)
    ? value
    : null;
}

function exactReference(item: PersonalPathItem): string {
  return item.kind === 'KNOWLEDGE'
    ? `KNOWLEDGE\u0000${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`
    : `CREATOR\u0000${item.courseId}\u0000${item.courseVersionId}\u0000${item.resourceKey ?? ''}`;
}

function normalizeAttachedCreatorOrder<T extends PersonalPathItem>(items: T[]): T[] {
  const knowledgeIds = new Set(items.flatMap((item) => item.kind === 'KNOWLEDGE' ? [item.itemId] : []));
  const children = new Map<string, T[]>();
  for (const item of items) {
    if (item.kind !== 'CREATOR' || !item.attachedToItemId || !knowledgeIds.has(item.attachedToItemId)) continue;
    const attached = children.get(item.attachedToItemId) ?? [];
    attached.push(item);
    children.set(item.attachedToItemId, attached);
  }
  return items.flatMap((item) => {
    if (item.kind === 'CREATOR' && item.attachedToItemId && knowledgeIds.has(item.attachedToItemId)) return [];
    return item.kind === 'KNOWLEDGE' ? [item, ...(children.get(item.itemId) ?? [])] : [item];
  });
}

function parseSnapshot(value: unknown): PersonalPathSnapshot | null {
  if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.title !== 'string'
    || (value.mode !== 'KNOWLEDGE' && value.mode !== 'INTERVIEW')
    || typeof value.baseCatalogVersionId !== 'string' || typeof value.baseCompositionHash !== 'string'
    || value.title.trim().length < 1 || value.title.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(value.title)
    || !Array.isArray(value.items) || value.items.length > 200 || !isRecord(value.display)) return null;
  const ids = new Set<string>();
  const exact = new Set<string>();
  const knowledgeIds = new Set<string>();
  for (const item of value.items) {
    if (!isRecord(item) || typeof item.itemId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.itemId) || ids.has(item.itemId)) return null;
    ids.add(item.itemId);
    if (item.kind === 'KNOWLEDGE') {
      if (![item.packVersionId, item.unitId, item.unitKey].every((part) => typeof part === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(part))) return null;
      if (item.sourceCatalogVersionId !== undefined && item.sourceModuleKey === undefined) return null;
      if (item.sourceCatalogVersionId !== undefined && (typeof item.sourceCatalogVersionId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.sourceCatalogVersionId))) return null;
      if (item.sourceModuleKey !== undefined && (typeof item.sourceModuleKey !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.sourceModuleKey))) return null;
      if (item.sourceModuleTitle !== undefined && (typeof item.sourceModuleTitle !== 'string' || item.sourceModuleTitle.length < 1 || item.sourceModuleTitle.length > 200)) return null;
      const key = `KNOWLEDGE\u0000${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`;
      if (exact.has(key)) return null;
      exact.add(key);
      knowledgeIds.add(item.itemId);
    } else if (item.kind === 'CREATOR') {
      if (typeof item.courseId !== 'string' || typeof item.courseVersionId !== 'string'
        || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.courseId) || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.courseVersionId)
        || (item.resourceKey !== undefined && (typeof item.resourceKey !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.resourceKey)))
        || (item.attachedToItemId !== undefined && (typeof item.attachedToItemId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(item.attachedToItemId)))) return null;
      const key = `CREATOR\u0000${item.courseId}\u0000${item.courseVersionId}\u0000${item.resourceKey ?? ''}`;
      if (exact.has(key)) return null;
      exact.add(key);
    } else return null;
  }
  if (value.items.some((item) => isRecord(item) && item.kind === 'CREATOR' && item.attachedToItemId && !knowledgeIds.has(String(item.attachedToItemId)))) return null;
  for (const [itemId, display] of Object.entries(value.display)) {
    if (!ids.has(itemId) || !isRecord(display) || typeof display.title !== 'string' || display.title.length < 1 || display.title.length > 300
      || (display.sourceTitle !== undefined && (typeof display.sourceTitle !== 'string' || display.sourceTitle.length > 300))) return null;
  }
  if ([...ids].some((itemId) => !Object.hasOwn(value.display as object, itemId))) return null;
  return value as unknown as PersonalPathSnapshot;
}

function displayFor(snapshot: PersonalPathSnapshot, itemId: string) {
  const value = Object.hasOwn(snapshot.display, itemId) ? snapshot.display[itemId] : undefined;
  return value && typeof value.title === 'string'
    ? { title: value.title, ...(typeof value.sourceTitle === 'string' ? { sourceTitle: value.sourceTitle } : {}) }
    : { title: 'Nội dung đã lưu' };
}

function moduleForReference(item: PersonalPathKnowledgeItem, catalog: Record<string, unknown>, requestedModuleKey?: string, selectable = false) {
  const modules = Array.isArray(catalog.modules) ? catalog.modules : [];
  if (selectable && catalog.status !== 'PUBLISHED') return null;
  for (const value of modules) {
    if (!isRecord(value) || typeof value.key !== 'string' || !Array.isArray(value.references)) continue;
    if (selectable && value.canStart !== true) continue;
    if (requestedModuleKey && value.key !== requestedModuleKey) continue;
    if (value.references.some((reference) => isRecord(reference) && reference.packVersionId === item.packVersionId
      && reference.unitId === item.unitId && reference.unitKey === item.unitKey)) {
      return {
        sourceCatalogVersionId: String(catalog.catalogVersionId),
        sourceModuleKey: value.key,
        ...(typeof value.title === 'string' && value.title.trim() ? { sourceModuleTitle: value.title.trim() } : {}),
      };
    }
  }
  return null;
}


function displayRecord(entries: Array<[string, { title: string; sourceTitle?: string }]>): PersonalPathDisplay {
  const display = Object.create(null) as PersonalPathDisplay;
  for (const [key, value] of entries) display[key] = value;
  return display;
}

function creatorVersionKey(courseId: string, courseVersionId: string): string {
  return `${courseId}\u0000${courseVersionId}`;
}

async function mapConcurrent<T, R>(items: T[], concurrency: number, mapper: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await mapper(items[index]!);
    }
  }));
  return results;
}

function starterSnapshot(catalog: Record<string, unknown>): PersonalPathSnapshot {
  const modules = Array.isArray(catalog.modules) ? catalog.modules : [];
  const items: PersonalPathKnowledgeItem[] = [];
  const displayEntries: Array<[string, { title: string; sourceTitle?: string }]> = [];
  const seen = new Set<string>();
  for (const value of modules) {
    if (!isRecord(value) || !Array.isArray(value.references)) continue;
    for (const reference of value.references) {
      if (!isRecord(reference) || typeof reference.packVersionId !== 'string' || typeof reference.unitId !== 'string' || typeof reference.unitKey !== 'string') continue;
      const item: PersonalPathKnowledgeItem = {
        itemId: `unit-${hash([reference.packVersionId, reference.unitId, reference.unitKey]).slice(0, 24)}`,
        kind: 'KNOWLEDGE',
        packVersionId: reference.packVersionId,
        unitId: reference.unitId,
        unitKey: reference.unitKey,
        ...(typeof catalog.catalogVersionId === 'string' && typeof value.key === 'string' ? {
          sourceCatalogVersionId: catalog.catalogVersionId,
          sourceModuleKey: value.key,
          ...(typeof value.title === 'string' && value.title.trim() ? { sourceModuleTitle: value.title.trim() } : {}),
        } : {}),
      };
      const exact = exactReference(item);
      if (seen.has(exact)) continue;
      seen.add(exact);
      items.push(item);
      displayEntries.push([item.itemId, {
        title: typeof reference.unitTitle === 'string' ? reference.unitTitle : typeof value.title === 'string' ? value.title : reference.unitKey,
        ...(typeof catalog.title === 'string' ? { sourceTitle: catalog.title } : {}),
      }]);
    }
  }
  return {
    schemaVersion: 1,
    title: typeof catalog.title === 'string' ? catalog.title : 'Lộ trình cá nhân',
    mode: catalog.mode as PersonalPathSnapshot['mode'],
    ...(typeof catalog.topicKey === 'string' ? { topicKey: catalog.topicKey } : {}),
    ...(typeof catalog.roleKey === 'string' ? { roleKey: catalog.roleKey } : {}),
    baseCatalogVersionId: String(catalog.catalogVersionId),
    baseCompositionHash: String(catalog.compositionHash),
    items,
    display: displayRecord(displayEntries),
  };
}

function practiceKeys(unit: Record<string, unknown>): string[] {
  return Array.isArray(unit.practiceItems)
    ? [...new Set(unit.practiceItems.flatMap((item) => isRecord(item) && typeof item.key === 'string' && item.key ? [item.key] : []))]
    : [];
}

function snapshotOwnerUnit(pack: GoalLearningPackVersionSnapshot | null, item: PersonalPathKnowledgeItem) {
  if (!pack || pack.id !== item.packVersionId || pack.isFoundation !== true) return null;
  const unit = pack.units.find((value) => isRecord(value) && value.id === item.unitId && value.key === item.unitKey
    && value.courseId === null && value.courseVersionId === null && value.lessonVersionId === null);
  return unit ? unit as Record<string, unknown> : null;
}

@Injectable()
export class PersonalPathService {
  constructor(private readonly prisma: PrismaService) {}

  async save(userId: string, planId: string, rawInput: unknown) {
    const parsed = validatePersonalPathSaveInput(rawInput);
    if (!parsed.success) throw new PersonalPathError(400, parsed.message);
    const input = parsed.data;
    if (!userId || input.expectedActivePlanId !== planId) {
      throw new PersonalPathError(409, 'Active learning path changed; reload before saving');
    }

    const plan = await this.findOwnedPlan(userId, planId);
    const catalog = selection(plan.catalogSelection);
    if (!catalog) throw new PersonalPathError(409, 'This goal plan has no retained catalog snapshot');

    const payloadHash = hash({ planId, expectedActivePlanId: input.expectedActivePlanId, expectedRevision: input.expectedRevision, title: input.title, items: input.items });
    const dedupeKey = `${userId}:PERSONAL_PATH:${input.commandId}`;
    const prior = await this.prisma.learningJourneyEvent.findUnique({ where: { dedupeKey } });
    if (prior) return this.replay(prior, userId, planId, payloadHash);

    if (plan.status !== 'ACTIVE') throw new PersonalPathError(409, 'Resume this saved path before editing it');
    if (plan.personalPathRevision !== input.expectedRevision) throw new PersonalPathError(409, 'Path revision changed; reload and keep your draft before saving');
    const currentSnapshot = plan.personalPath === null ? null : parseSnapshot(plan.personalPath);
    if (plan.personalPath !== null && !currentSnapshot) throw new PersonalPathError(409, 'Saved personal path is unavailable; history is retained');
    if (!currentSnapshot && !input.items.some((item) => item.kind === 'KNOWLEDGE')) {
      throw new PersonalPathError(400, 'Start a personal path with at least one available knowledge item');
    }

    if (input.expectedRevision >= 2_147_483_647) throw new PersonalPathError(409, 'Path revision limit reached; history is retained');
    const nextSnapshot = await this.resolveSnapshot(plan, catalog, currentSnapshot, input);
    const nextRevision = input.expectedRevision + 1;
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', userId);
      const previous = await tx.learningJourneyEvent.findUnique({ where: { dedupeKey } });
      if (previous) return this.replay(previous, userId, planId, payloadHash);

      const active = await tx.goalPlan.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
      const current = await tx.goalPlan.findFirst({ where: { id: planId, userId, status: 'ACTIVE' } }) as PersonalPathPlan | null;
      const currentCatalog = selection(current?.catalogSelection);
      if (!current || active?.id !== input.expectedActivePlanId
        || current.personalPathRevision !== input.expectedRevision
        || !currentCatalog || currentCatalog.catalogVersionId !== catalog.catalogVersionId
        || currentCatalog.compositionHash !== catalog.compositionHash) {
        throw new PersonalPathError(409, 'Active path or revision changed; reload before saving');
      }

      const changed = await tx.goalPlan.updateMany({
        where: { id: planId, userId, status: 'ACTIVE', personalPathRevision: input.expectedRevision },
        data: { personalPath: nextSnapshot as unknown as Prisma.InputJsonValue, personalPathRevision: nextRevision },
      });
      if (changed.count !== 1) throw new PersonalPathError(409, 'Path revision changed; reload before saving');
      await tx.learningJourneyEvent.create({ data: {
        userId,
        goalPlanId: planId,
        eventType: 'PERSONAL_PATH_SAVED',
        entityType: 'PERSONAL_PATH',
        entityId: planId,
        dedupeKey,
        metadata: { previousRevision: input.expectedRevision, revision: nextRevision, payloadHash, snapshot: nextSnapshot } as unknown as Prisma.InputJsonValue,
      } });
      return { planId, revision: nextRevision, snapshot: nextSnapshot };
    });
    return result;
  }

  async get(userId: string, planId: string) {
    const plan = await this.findOwnedPlan(userId, planId);
    const catalog = selection(plan.catalogSelection);
    if (!catalog) throw new PersonalPathError(404, 'Personal paths require a saved catalog goal');
    const snapshot = plan.personalPath === null ? starterSnapshot(catalog) : parseSnapshot(plan.personalPath);
    if (plan.personalPath !== null && !snapshot) throw new PersonalPathError(409, 'Saved personal path is unavailable; history is retained');
    return { ...await this.project(plan, catalog, snapshot!), isSaved: plan.personalPath !== null };
  }

  async getJourney(userId: string, planId: string) {
    const plan = await this.findOwnedPlan(userId, planId);
    return this.getJourneyForPlan(userId, plan);
  }

  async getJourneyForPlan(userId: string, plan: PersonalPathPlan) {
    if (plan.userId !== userId) throw new PersonalPathError(403, 'This learning path is unavailable');
    const catalog = selection(plan.catalogSelection);
    if (!catalog) throw new PersonalPathError(404, 'Personal paths require a saved catalog goal');
    const snapshot = plan.personalPath === null ? starterSnapshot(catalog) : parseSnapshot(plan.personalPath);
    if (plan.personalPath !== null && !snapshot) throw new PersonalPathError(409, 'Saved personal path is unavailable; history is retained');
    const projected = await this.project(plan, catalog, snapshot!);
    const hasAvailableKnowledge = projected.items.some((item) => item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE');
    const focus = projected.originalTemplate.focusModuleKey ?? projected.originalTemplate.focus;
    const next = projected.items.find((item) => item.itemId === projected.nextAction.itemId);
    return {
      status: 'READY',
      mode: 'PERSONAL_PATH',
      availability: hasAvailableKnowledge ? 'AVAILABLE' : 'UNAVAILABLE',
      goalPlanId: plan.id,
      personalPath: projected.snapshot,
      personalPathRevision: projected.revision,
      originalTemplate: projected.originalTemplate,
      items: projected.items,
      personalProgression: projected.progression,
      nextAction: next
        ? { action: next.selfPractice?.attempted ? 'RESUME_PERSONAL_ITEM' : 'START_PERSONAL_ITEM', targetType: 'PERSONAL_PATH_ITEM', targetId: next.itemId, reasonCode: projected.nextAction.reasonCode, focus: typeof focus === 'string' && focus ? focus : null }
        : { action: 'NO_ACTION', targetType: 'PERSONAL_PATH', targetId: plan.id, reasonCode: projected.nextAction.reasonCode },
      goalAchievement: { achieved: false, claimKeys: [] },
      claims: [],
      generatedAt: new Date().toISOString(),
    };
  }

  async history(userId: string, planId: string, page: number, pageSize: number) {
    await this.findOwnedPlan(userId, planId);
    const events = await this.prisma.learningJourneyEvent.findMany({
      where: { userId, goalPlanId: planId, eventType: 'PERSONAL_PATH_SAVED' },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: { id: true, occurredAt: true, metadata: true },
    });
    const hasMore = events.length > pageSize;
    return {
      items: events.slice(0, pageSize).flatMap((event) => {
        const metadata = isRecord(event.metadata) ? event.metadata : {};
        const snapshot = parseSnapshot(metadata.snapshot);
        return snapshot && Number.isInteger(metadata.revision)
          ? [{ eventId: event.id, revision: metadata.revision, occurredAt: event.occurredAt, snapshot }]
          : [];
      }),
      page,
      pageSize,
      hasMore,
    };
  }

  async getCreatorCandidate(userId: string, planId: string, courseId: string, courseVersionId: string) {
    const plan = await this.findOwnedPlan(userId, planId);
    if (plan.status !== 'ACTIVE') throw new PersonalPathError(409, 'Resume this saved path before adding Creator resources');
    if (![courseId, courseVersionId].every((value) => /^[A-Za-z0-9._:-]{1,160}$/.test(value))) {
      throw new PersonalPathError(400, 'Course and version identifiers are invalid');
    }
    const lookup = await getCreatorResourceManifest(courseId, courseVersionId);
    if (lookup.status !== 'AVAILABLE') return lookup;
    const { manifest } = lookup;
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { userId, courseId, courseVersionId, revokedAt: null },
      select: { id: true },
    });
    const accessible = Boolean(enrollment);
    return {
      status: 'AVAILABLE' as const,
      selectable: manifest.newSelectable,
      manifest,
      access: accessible ? 'AVAILABLE' as const : 'LOCKED' as const,
      accessReason: accessible ? null : 'An active enrollment pinned to this exact Course version is required.',
    };
  }

  static isKnowledgeMember(value: unknown, reference: { packVersionId: string; unitId: string; unitKey: string }): boolean {
    const snapshot = parseSnapshot(value);
    return Boolean(snapshot && snapshot.items.some((item) => item.kind === 'KNOWLEDGE' && item.packVersionId === reference.packVersionId
        && item.unitId === reference.unitId && item.unitKey === reference.unitKey));
  }

  static isPackMember(value: unknown, packVersionId: string): boolean {
    const snapshot = parseSnapshot(value);
    return Boolean(snapshot && snapshot.items.some((item) => item.kind === 'KNOWLEDGE' && item.packVersionId === packVersionId));
  }

  static isValidSnapshot(value: unknown): boolean {
    return parseSnapshot(value) !== null;
  }

  private async findOwnedPlan(userId: string, planId: string): Promise<PersonalPathPlan> {
    const plan = await this.prisma.goalPlan.findUnique({ where: { id: planId } }) as PersonalPathPlan | null;
    if (!plan) throw new PersonalPathError(404, 'This learning path does not exist');
    if (plan.userId !== userId) throw new PersonalPathError(403, 'This learning path belongs to another learner');
    return plan;
  }

  private replay(event: { userId: string; goalPlanId: string | null; eventType: string; metadata: unknown }, userId: string, planId: string, payloadHash: string) {
    const metadata = isRecord(event?.metadata) ? event.metadata : {};
    const snapshot = parseSnapshot(metadata.snapshot);
    if (event?.userId !== userId || event?.goalPlanId !== planId || event?.eventType !== 'PERSONAL_PATH_SAVED'
      || metadata.payloadHash !== payloadHash || !snapshot || !Number.isInteger(metadata.revision)) {
      throw new PersonalPathError(409, 'Idempotency key already belongs to a different path change');
    }
    return { planId, revision: metadata.revision, snapshot };
  }

  private async resolveSnapshot(
    plan: PersonalPathPlan,
    catalog: Record<string, unknown>,
    previous: PersonalPathSnapshot | null,
    input: SavePersonalPathInput,
  ): Promise<PersonalPathSnapshot> {
    const priorByReference = new Map((previous?.items ?? []).map((item) => [exactReference(item), item]));
    const packIds = [...new Set(input.items.flatMap((item) => item.kind === 'KNOWLEDGE' && !priorByReference.has(exactReference(item)) ? [item.packVersionId] : []))];
    const packs = await Promise.all(packIds.map((id) => getGoalLearningPackVersionSnapshot(id)));
    const packById = new Map(packIds.map((id, index) => [id, packs[index] ?? null]));
    const templateReferences = new Set<string>();
    for (const module of Array.isArray(catalog.modules) ? catalog.modules : []) {
      if (!isRecord(module) || !Array.isArray(module.references)) continue;
      for (const reference of module.references) {
        if (isRecord(reference) && typeof reference.packVersionId === 'string' && typeof reference.unitId === 'string' && typeof reference.unitKey === 'string') {
          templateReferences.add(`KNOWLEDGE\u0000${reference.packVersionId}\u0000${reference.unitId}\u0000${reference.unitKey}`);
        }
      }
    }
    const needsHistoricalLookup = input.items.some((item) => !priorByReference.has(exactReference(item))
      && (item.kind === 'CREATOR' || packById.get(item.packVersionId)?.status === 'RETIRED'));
    const historicalItems = new Map<string, { item: PersonalPathItem; display: { title: string; sourceTitle?: string } }>();
    if (needsHistoricalLookup) {
      const events = await this.prisma.learningJourneyEvent.findMany({
        where: { userId: plan.userId, goalPlanId: plan.id, eventType: 'PERSONAL_PATH_SAVED' },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        select: { metadata: true },
      });
      for (const event of events) {
        const metadata = isRecord(event.metadata) ? event.metadata : {};
        const snapshot = parseSnapshot(metadata.snapshot);
        if (!snapshot) continue;
        for (const item of snapshot.items) {
          const key = exactReference(item);
          if (!historicalItems.has(key)) {
            const retainedItem = item.kind === 'KNOWLEDGE' && item.sourceModuleKey && !item.sourceCatalogVersionId
              ? { ...item, sourceCatalogVersionId: snapshot.baseCatalogVersionId }
              : item;
            historicalItems.set(key, { item: retainedItem, display: displayFor(snapshot, item.itemId) });
          }
        }
      }
    }
    const requestedModuleVersions = [...new Set(input.items.flatMap((item) => item.kind === 'KNOWLEDGE'
      && item.sourceCatalogVersionId && !priorByReference.has(exactReference(item)) && !historicalItems.has(exactReference(item))
      && item.sourceCatalogVersionId !== String(catalog.catalogVersionId)
      ? [item.sourceCatalogVersionId] : []))];
    const moduleCatalogs = await mapConcurrent(requestedModuleVersions, 8, (versionId) => getCatalogSelectionSnapshot(versionId, { throwOnUnavailable: true }));
    const moduleCatalogByVersion = new Map(requestedModuleVersions.map((versionId, index) => [
      versionId,
      moduleCatalogs[index] ? moduleCatalogs[index] as unknown as Record<string, unknown> : null,
    ]));
    const newCreatorItems = input.items.filter((item): item is PersonalPathCreatorItem => item.kind === 'CREATOR'
      && !priorByReference.has(exactReference(item)) && !historicalItems.has(exactReference(item)));
    const creatorVersions = [...new Map(newCreatorItems.map((item) => [creatorVersionKey(item.courseId, item.courseVersionId), {
      courseId: item.courseId, courseVersionId: item.courseVersionId,
    }])).values()];
    const creatorLookups = await mapConcurrent(creatorVersions, 12, ({ courseId, courseVersionId }) => getCreatorResourceManifest(courseId, courseVersionId));
    const creatorManifestByVersion = new Map(creatorVersions.map((version, index) => [
      creatorVersionKey(version.courseId, version.courseVersionId), creatorLookups[index]!,
    ]));
    const displayEntries: Array<[string, { title: string; sourceTitle?: string }]> = [];
    const resolvedItems: PersonalPathItem[] = [];

    for (const item of input.items) {
      const exact = exactReference(item);
      const prior = priorByReference.get(exact);
      const historical = historicalItems.get(exact);
      const retained = prior ?? historical?.item;
      if (retained) {
        if (item.kind === 'KNOWLEDGE' && retained.kind === 'KNOWLEDGE') {
          const retainedModule = retained.sourceCatalogVersionId && retained.sourceModuleKey
            ? {
              sourceCatalogVersionId: retained.sourceCatalogVersionId,
              sourceModuleKey: retained.sourceModuleKey,
              ...(retained.sourceModuleTitle ? { sourceModuleTitle: retained.sourceModuleTitle } : {}),
            }
            : moduleForReference(retained, catalog) ?? (retained.sourceModuleKey ? {
              sourceCatalogVersionId: previous?.baseCatalogVersionId ?? String(catalog.catalogVersionId),
              sourceModuleKey: retained.sourceModuleKey,
            } : {});
          const { sourceCatalogVersionId: _submittedCatalogVersionId, sourceModuleKey: _submittedModuleKey, ...requestedItem } = item;
          resolvedItems.push({ ...requestedItem, ...retainedModule });
        } else resolvedItems.push(item);
        displayEntries.push([item.itemId, prior ? displayFor(previous!, prior.itemId) : historical!.display]);
        continue;
      }
      if (item.kind === 'CREATOR') {
        const lookup = creatorManifestByVersion.get(creatorVersionKey(item.courseId, item.courseVersionId));
        if (!lookup || lookup.status !== 'AVAILABLE') {
          throw new PersonalPathError(409, lookup?.status === 'UNSUPPORTED'
            ? 'The exact Course version does not support Creator resources'
            : 'The exact Creator Course version is unavailable');
        }
        const manifest = lookup.manifest;
        if (!manifest.newSelectable) throw new PersonalPathError(409, 'This Creator version is not selectable for a new path item');
        const resource = item.resourceKey ? manifest.resources.find((candidate) => candidate.resourceKey === item.resourceKey) : null;
        if (item.resourceKey && !resource) throw new PersonalPathError(400, 'Creator resource does not exist in the exact Course version');
        resolvedItems.push(item);
        displayEntries.push([item.itemId, {
          title: resource?.title ?? manifest.title,
          sourceTitle: manifest.title,
        }]);
        continue;
      }

      const pack = packById.get(item.packVersionId) ?? null;
      if (!pack) throw new PersonalPathError(404, 'The exact knowledge version does not exist');
      const retainedTemplateReference = templateReferences.has(exact);
      if (pack.status !== 'PUBLISHED' && !(pack.status === 'RETIRED' && retainedTemplateReference)) {
        throw new PersonalPathError(409, 'New knowledge references must resolve to a published exact version or a retained exact version');
      }
      const unit = snapshotOwnerUnit(pack, item);
      if (!unit || typeof unit.title !== 'string' || unit.title.trim().length === 0) {
        throw new PersonalPathError(400, 'Knowledge reference does not match a published standalone Unit');
      }
      const sourceCatalogVersionId = item.sourceCatalogVersionId ?? String(catalog.catalogVersionId);
      const sourceCatalog = sourceCatalogVersionId === String(catalog.catalogVersionId)
        ? catalog
        : moduleCatalogByVersion.get(sourceCatalogVersionId);
      if (item.sourceCatalogVersionId && !sourceCatalog) {
        throw new PersonalPathError(409, 'The selected source catalog version is no longer available');
      }
      const module = sourceCatalog ? moduleForReference(item, sourceCatalog, item.sourceModuleKey, sourceCatalog !== catalog) : null;
      if (item.sourceCatalogVersionId && !module) {
        throw new PersonalPathError(400, 'Knowledge reference is not a member of the selected exact module');
      }
      resolvedItems.push({ ...item, ...(module ?? {}) });
      displayEntries.push([item.itemId, { title: unit.title, sourceTitle: pack.title }]);
    }

    const mode = catalog.mode as PersonalPathSnapshot['mode'];
    return {
      schemaVersion: 1,
      title: input.title,
      mode,
      ...(typeof catalog.topicKey === 'string' ? { topicKey: catalog.topicKey } : {}),
      ...(typeof catalog.roleKey === 'string' ? { roleKey: catalog.roleKey } : {}),
      baseCatalogVersionId: String(catalog.catalogVersionId),
      baseCompositionHash: String(catalog.compositionHash),
      items: normalizeAttachedCreatorOrder(resolvedItems),
      display: displayRecord(displayEntries),
    };
  }

  private async project(plan: PersonalPathPlan, catalog: Record<string, unknown>, snapshot: PersonalPathSnapshot): Promise<{
    planId: string;
    status: string;
    revision: number;
    snapshot: PersonalPathSnapshot;
    items: ProjectedPathItem[];
    originalTemplate: Record<string, unknown>;
    progression: { recorded: number; total: number; completedSelfPractice: boolean };
    nextAction: { action: 'START_PERSONAL_ITEM' | 'NO_ACTION'; reasonCode: string; itemId: string | null };
  }> {
    const knowledgeItems = snapshot.items.filter((item): item is PersonalPathKnowledgeItem => item.kind === 'KNOWLEDGE');
    const creatorItems = snapshot.items.filter((item): item is PersonalPathCreatorItem => item.kind === 'CREATOR');
    const packIds = [...new Set(knowledgeItems.map((item) => item.packVersionId))];
    const packs = await Promise.all(packIds.map((id) => getGoalLearningPackVersionSnapshot(id)));
    const packById = new Map(packIds.map((id, index) => [id, packs[index] ?? null]));
    const attempts = packIds.length > 0 ? await this.prisma.foundationPracticeAttempt.findMany({
      where: { userId: plan.userId, goalPlanId: plan.id, packVersionId: { in: packIds } },
      orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }],
    }) : [];
    const latest = new Map<string, PracticeAttemptProjection>();
    for (const attempt of attempts) {
      const key = `${attempt.packVersionId}\u0000${attempt.unitId}\u0000${attempt.practiceKey}`;
      if (!latest.has(key)) latest.set(key, attempt);
    }
    const creatorVersions = [...new Map(creatorItems.map((item) => [creatorVersionKey(item.courseId, item.courseVersionId), {
      courseId: item.courseId, courseVersionId: item.courseVersionId,
    }])).values()];
    const creatorLookups = await mapConcurrent(creatorVersions, 12, async ({ courseId, courseVersionId }) => {
      try { return await getCreatorResourceManifest(courseId, courseVersionId); }
      catch { return { status: 'UNKNOWN' as const }; }
    });
    const creatorManifestByVersion = new Map(creatorVersions.map((version, index) => [
      creatorVersionKey(version.courseId, version.courseVersionId), creatorLookups[index]!,
    ]));
    const creatorCourseIds = [...new Set(creatorVersions.map((version) => version.courseId))];
    const enrollments = creatorCourseIds.length > 0 ? await this.prisma.enrollment.findMany({
      where: { userId: plan.userId, courseId: { in: creatorCourseIds }, revokedAt: null },
      select: { courseId: true, courseVersionId: true },
    }) : [];
    const entitledVersions = new Set(enrollments.flatMap((enrollment) => typeof enrollment.courseVersionId === 'string'
      ? [creatorVersionKey(enrollment.courseId, enrollment.courseVersionId)] : []));
    const items: ProjectedPathItem[] = normalizeAttachedCreatorOrder(snapshot.items.map((item) => {
      const display = displayFor(snapshot, item.itemId);
      if (item.kind === 'CREATOR') {
        const lookup = creatorManifestByVersion.get(creatorVersionKey(item.courseId, item.courseVersionId));
        if (!lookup || lookup.status !== 'AVAILABLE') return {
          ...item, ...display,
          availability: lookup?.status === 'UNKNOWN' ? 'UNKNOWN' as const : 'UNAVAILABLE' as const,
          access: 'UNKNOWN' as const,
          reason: lookup?.status === 'UNKNOWN'
            ? 'Creator resource status could not be checked. Retry to confirm this saved reference.'
            : lookup?.status === 'UNSUPPORTED'
              ? 'This exact Course version does not publish supported Creator resources; the saved reference is retained.'
              : 'This exact Creator version is unavailable; the saved reference is retained.',
          selfPractice: null,
        };
        const { manifest } = lookup;
        const resource = item.resourceKey ? manifest.resources.find((candidate) => candidate.resourceKey === item.resourceKey) : null;
        const resourceExists = !item.resourceKey || Boolean(resource);
        const available = manifest.servingStatus === 'AVAILABLE' && manifest.retainedDeliverable && resourceExists;
        const access = entitledVersions.has(creatorVersionKey(item.courseId, item.courseVersionId))
          ? 'AVAILABLE' as const : 'LOCKED' as const;
        const reason = !resourceExists
          ? 'This exact resource is no longer present; the saved reference is retained.'
          : !available
            ? 'This Course version is no longer serving Creator resources; the saved reference is retained.'
            : access === 'LOCKED'
              ? 'An active enrollment pinned to this exact Course version is required.'
              : null;
        const projectedDisplay = displayFor(snapshot, item.itemId);
        return {
          ...item,
          ...projectedDisplay,
          availability: available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
          access,
          reason,
          creator: {
            courseSlug: manifest.slug,
            courseTitle: manifest.title,
            courseVersionNumber: manifest.versionNumber,
            price: manifest.price,
            accessRequirement: manifest.access,
            ...(resource ? { resourceKind: resource.kind, resourceSummary: resource.summary } : {}),
          },
          ...(available && access === 'AVAILABLE'
            ? { resourceHref: `/learn/${encodeURIComponent(item.courseId)}?${new URLSearchParams({ ...(item.resourceKey ? { creatorResourceKey: item.resourceKey } : {}), creatorVersionId: item.courseVersionId }).toString()}` }
            : {}),
          ...(available && access === 'LOCKED' && manifest.newSelectable
            ? { publicCourseHref: `/courses/${encodeURIComponent(manifest.slug)}?resourceVersionId=${encodeURIComponent(manifest.courseVersionId)}${item.resourceKey ? `&resourceKey=${encodeURIComponent(item.resourceKey)}#creator-resource-${encodeURIComponent(item.resourceKey)}` : ''}` }
            : {}),
          selfPractice: null,
        };
      }
      const pack = packById.get(item.packVersionId) ?? null;
      const unit = snapshotOwnerUnit(pack, item);
      const available = Boolean(pack && ['PUBLISHED', 'RETIRED'].includes(pack.status) && unit && (!('status' in unit) || ['PUBLISHED', 'RETIRED'].includes(String(unit.status))));
      const keys = unit ? practiceKeys(unit) : [];
      const unitAttempts = keys.flatMap((key) => {
        const attempt = latest.get(`${item.packVersionId}\u0000${item.unitId}\u0000${key}`);
        return attempt ? [{ key, correct: Boolean(attempt.isCorrect), id: attempt.id, attemptedAt: attempt.attemptedAt }] : [];
      });
      const completed = available && keys.length > 0 && unitAttempts.length === keys.length && unitAttempts.every((attempt) => attempt.correct);
      const prerequisites = unit && Array.isArray(unit.prerequisiteKeys) ? unit.prerequisiteKeys.filter((key): key is string => typeof key === 'string') : [];
      return {
        ...item,
        ...display,
        ...(!item.sourceModuleTitle && item.sourceModuleKey && (!item.sourceCatalogVersionId || item.sourceCatalogVersionId === String(catalog.catalogVersionId))
          ? moduleForReference(item, catalog, item.sourceModuleKey) ?? {} : {}),
        availability: available ? 'AVAILABLE' as const : 'UNAVAILABLE' as const,
        reason: available ? null : 'Exact knowledge version is unavailable; saved history is retained.',
        estimatedMinutes: unit && typeof unit.estimatedMinutes === 'number' ? unit.estimatedMinutes : null,
        missingPrerequisites: prerequisites.filter((key) => !knowledgeItems.some((selected) => selected.packVersionId === item.packVersionId && selected.unitKey === key)),
        selfPractice: {
          attempted: unitAttempts.length,
          total: available ? keys.length : null,
          needsRevisit: unitAttempts.some((attempt) => !attempt.correct),
          completed,
          historyCount: attempts.filter((attempt) => attempt.packVersionId === item.packVersionId && attempt.unitId === item.unitId).length,
        },
      };
    }));
    const remaining = items.filter((item) => item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE' && item.selfPractice?.completed !== true);
    const unfinished = remaining.find((item) => (item.selfPractice?.attempted ?? 0) > 0);
    const focus = typeof catalog.focusModuleKey === 'string' ? catalog.focusModuleKey.trim().toLowerCase()
      : typeof catalog.focus === 'string' ? catalog.focus.trim().toLowerCase() : '';
    const focused = focus ? remaining.find((item) => item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE'
      && (String(item.unitKey).toLowerCase() === focus || (item.sourceModuleKey && item.sourceModuleKey.toLowerCase() === focus))) : null;
    const next = unfinished ?? focused ?? remaining[0] ?? null;
    const reasonCode = next && next === unfinished ? 'RESUME_UNFINISHED_ITEM'
      : next && next === focused ? 'SELF_REPORTED_FOCUS'
        : next ? (next.missingPrerequisites?.length ? 'PREREQUISITE_RECOMMENDED' : 'NEXT_PERSONAL_ITEM')
          : snapshot.items.length === 0 ? 'EMPTY_PERSONAL_PATH'
            : items.some((item) => item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE') ? 'ALL_AVAILABLE_ITEMS_SELF_PRACTICED'
              : 'NO_AVAILABLE_KNOWLEDGE';
    const availableKnowledge = items.filter((item) => item.kind === 'KNOWLEDGE' && item.availability === 'AVAILABLE');
    const completedCount = availableKnowledge.filter((item) => item.selfPractice?.completed === true).length;
    return {
      planId: plan.id,
      status: plan.status,
      revision: plan.personalPathRevision,
      snapshot,
      items,
      originalTemplate: await this.originalTemplate(catalog),
      progression: {
        recorded: completedCount,
        total: availableKnowledge.length,
        completedSelfPractice: availableKnowledge.length > 0 && completedCount === availableKnowledge.length,
      },
      nextAction: { action: next ? 'START_PERSONAL_ITEM' : 'NO_ACTION', reasonCode, itemId: next?.itemId ?? null },
    };
  }

  private async originalTemplate(catalog: Record<string, unknown>) {
    const original: Record<string, unknown> = {
      catalogVersionId: catalog.catalogVersionId,
      compositionHash: catalog.compositionHash,
      title: catalog.title,
      mode: catalog.mode,
      ...(typeof catalog.topicKey === 'string' ? { topicKey: catalog.topicKey } : {}),
      ...(typeof catalog.roleKey === 'string' ? { roleKey: catalog.roleKey } : {}),
      ...(typeof catalog.focus === 'string' ? { focus: catalog.focus } : {}),
      ...(typeof catalog.focusModuleKey === 'string' ? { focusModuleKey: catalog.focusModuleKey } : {}),
    };
    try {
      const current = await getCatalogSelectionSnapshot(String(catalog.catalogVersionId), { throwOnUnavailable: true });
      if (!current) return { ...original, status: 'MISSING', notice: 'Mẫu lộ trình gốc không còn khả dụng; các mục kiến thức cá nhân vẫn được kiểm tra theo phiên bản chính xác.' };
      return {
        ...original,
        status: current.status,
        ...(current.status === 'PUBLISHED' ? {} : { notice: current.notice || `Mẫu lộ trình gốc ở trạng thái ${current.status}; các mục cá nhân vẫn tiếp tục theo quyền phục vụ riêng.` }),
      };
    } catch {
      return { ...original, status: 'UNAVAILABLE', notice: 'Chưa kiểm tra được trạng thái mẫu gốc; các mục cá nhân vẫn được kiểm tra theo phiên bản chính xác.' };
    }
  }
}
