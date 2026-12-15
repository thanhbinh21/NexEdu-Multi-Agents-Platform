import type { RoadmapDataset } from '../../packages/types/src/roadmap.js';
import { createHash } from 'node:crypto';

export const LEGACY_CATALOG_HASH = 'b2bb52225bd9e011dde8163c67d350cb953e090abec3af986251527e5b45801f';

const record = (value: unknown): value is Record<string, any> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const itemId = (placement: any): string | null => typeof placement?.itemId === 'string'
  ? placement.itemId
  : typeof placement?.ref?.itemId === 'string' ? placement.ref.itemId : null;

export function datasetHash(value: unknown): string {
  const canonical = (entry: unknown): string => Array.isArray(entry)
    ? `[${entry.map(canonical).join(',')}]`
    : entry && typeof entry === 'object'
      ? `{${Object.entries(entry).sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`).join(',')}}`
      : JSON.stringify(entry);
  return createHash('sha256').update(canonical(value)).digest('hex');
}

export function classifyCatalogState(
  row: { status: string; draft_dataset: unknown; published_dataset: unknown },
  legacyHash: string,
  currentHash: string,
): 'LEGACY' | 'CURRENT' {
  if (row.status !== 'PUBLISHED') throw new Error('Catalog baseline mismatch: expected a published catalog.');
  const draftHash = datasetHash(row.draft_dataset);
  const publishedHash = datasetHash(row.published_dataset);
  if (draftHash === legacyHash && publishedHash === legacyHash) return 'LEGACY';
  if (draftHash === currentHash && publishedHash === currentHash) return 'CURRENT';
  throw new Error('Catalog baseline mismatch: expected the pinned old snapshot or the exact new snapshot.');
}

function targetsFor(sourceRoadmapId: string, dataset: RoadmapDataset): string[] {
  const targetIds = sourceRoadmapId === 'roadmap.frontend'
    ? ['roadmap.frontend-react', 'roadmap.frontend-vue']
    : sourceRoadmapId === 'roadmap.cloud-engineer'
      ? ['roadmap.cloud-engineer-aws', 'roadmap.cloud-engineer-multicloud']
      : [];
  return targetIds.filter(id => dataset.roadmaps.some(roadmap => roadmap.id === id));
}

function uniqueTargetForItems(targetIds: string[], ids: Iterable<string>, dataset: RoadmapDataset): string | null {
  const itemIds = new Set(ids);
  const candidates = targetIds.filter(targetId => {
    const roadmap = dataset.roadmaps.find(row => row.id === targetId);
    if (!roadmap) return false;
    return roadmap.placements.some(placement => itemIds.has(placement.itemId)
      && !targetIds.some(otherId => otherId !== targetId
        && dataset.roadmaps.find(other => other.id === otherId)?.placements.some(otherPlacement => otherPlacement.itemId === placement.itemId)));
  });
  return candidates.length === 1 ? candidates[0]! : null;
}

function explicitChoiceTarget(sourceRoadmapId: string, choices: Record<string, unknown>): string | null {
  if (sourceRoadmapId === 'roadmap.frontend') {
    if (choices['frontend.framework-track'] === 'track-vue') return 'roadmap.frontend-vue';
    if (choices['frontend.framework-track'] === 'track-react') return 'roadmap.frontend-react';
  }
  if (sourceRoadmapId === 'roadmap.cloud-engineer') {
    if (choices['cloud.provider-choice'] === 'choice-cloud-agnostic') return 'roadmap.cloud-engineer-multicloud';
    if (choices['cloud.provider-choice'] === 'choice-aws') return 'roadmap.cloud-engineer-aws';
  }
  return null;
}

export function resolveRoadmapTarget(
  sourceRoadmapId: string | null,
  choices: Record<string, unknown>,
  document: Record<string, any> | undefined,
  cursorItemId: string | null,
  dataset: RoadmapDataset,
): string | null {
  if (!sourceRoadmapId) return null;
  const targets = targetsFor(sourceRoadmapId, dataset);
  if (!targets.length) return sourceRoadmapId;

  const selectedTarget = explicitChoiceTarget(sourceRoadmapId, choices);
  if (selectedTarget && targets.includes(selectedTarget)) return selectedTarget;

  if (document) {
    const placements: any[] = Array.isArray(document.placements) ? document.placements : [];
    const selectedBranchItems: string[] = [];
    for (const choiceSet of Array.isArray(document.choiceSets) ? document.choiceSets : []) {
      const picked = choices[choiceSet.id];
      const candidate = Array.isArray(choiceSet.candidates) ? choiceSet.candidates.find((entry: any) => entry.id === picked) : null;
      if (candidate?.kind === 'BRANCH' && typeof candidate.branchId === 'string') {
        selectedBranchItems.push(...placements.filter(placement => placement?.branchId === candidate.branchId)
          .map(itemId).filter((id: string | null): id is string => id !== null));
      }
    }
    const selectedBranchTarget = uniqueTargetForItems(targets, selectedBranchItems, dataset);
    if (selectedBranchTarget) return selectedBranchTarget;
    const documentTarget = uniqueTargetForItems(targets, placements.map(itemId).filter((id): id is string => id !== null), dataset);
    return documentTarget;
  }

  if (cursorItemId) return uniqueTargetForItems(targets, [cursorItemId], dataset);
  return null;
}

export function flattenPersonalDocument(
  rawDocument: Record<string, any>,
  selectedChoices: Record<string, unknown>,
): { document: Record<string, any>; changed: boolean } {
  const doc = structuredClone(rawDocument);
  const choiceSets: any[] = Array.isArray(doc.choiceSets) ? doc.choiceSets : [];
  const branches: any[] = Array.isArray(doc.branches) ? doc.branches : [];
  const placements: any[] = Array.isArray(doc.placements) ? doc.placements : [];
  const relations: any[] = Array.isArray(doc.relations) ? doc.relations : [];
  const hasBranchMetadata = branches.length > 0 || choiceSets.length > 0
    || placements.some(placement => record(placement) && ('branchId' in placement || 'choiceMembership' in placement));
  if (!hasBranchMetadata) return { document: doc, changed: false };

  const knownBranchIds = new Set<string>(branches.map(branch => branch?.id).filter((id: unknown): id is string => typeof id === 'string'));
  const membershipsValid = placements.every(placement => !placement?.branchId || knownBranchIds.has(placement.branchId))
    && placements.every(placement => !placement?.choiceMembership
      || choiceSets.some(choice => choice.id === placement.choiceMembership.choiceSetId
        && choice.candidates?.some((candidate: any) => candidate.id === placement.choiceMembership.candidateId)));
  const allResolved = membershipsValid && choiceSets.length > 0 && choiceSets.every(choice => {
    const picked = selectedChoices[choice.id];
    return typeof picked === 'string' && Array.isArray(choice.candidates) && choice.candidates.some(candidate => candidate.id === picked);
  });

  let retained = placements;
  if (allResolved) {
    const selectedBranchIds = new Set<string>();
    for (const choice of choiceSets) {
      const candidate = choice.candidates.find((row: any) => row.id === selectedChoices[choice.id]);
      if (candidate?.kind === 'BRANCH' && typeof candidate.branchId === 'string') selectedBranchIds.add(candidate.branchId);
    }
    retained = placements.filter(placement => {
      if (placement.choiceMembership
        && selectedChoices[placement.choiceMembership.choiceSetId] !== placement.choiceMembership.candidateId) return false;
      return !placement.branchId || selectedBranchIds.has(placement.branchId);
    });
  }

  const nextPlacements = [...retained].sort((left, right) => (left.order ?? 0) - (right.order ?? 0)).map((placement, order) => {
    const copy = { ...placement, order };
    delete copy.branchId;
    delete copy.choiceMembership;
    return copy;
  });
  const retainedIds = new Set(nextPlacements.map(placement => placement.id));
  doc.branches = [];
  doc.choiceSets = [];
  doc.placements = nextPlacements;
  doc.relations = relations.filter(relation => retainedIds.has(relation.fromPlacementId) && retainedIds.has(relation.toPlacementId));
  return { document: doc, changed: true };
}

function expectedTarget(value: string): { host: string; port: number; database: string } {
  const match = /^([^/:?#]+):(\d{1,5})\/([^/?#]+)$/.exec(value);
  const port = match ? Number(match[2]) : 0;
  if (!match || port < 1 || port > 65535) throw new Error('Expected production owner target must be host:port/database.');
  return { host: match[1]!.toLowerCase(), port, database: decodeURIComponent(match[3]!) };
}

export function assertProductionTarget(service: 'catalog' | 'learning', connectionString: string, expected: string) {
  const target = expectedTarget(expected);
  let url: URL;
  try { url = new URL(connectionString); } catch { throw new Error(`Missing or invalid ${service} production database URL.`); }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const port = Number(url.port || '5432');
  const schema = url.searchParams.get('schema') || 'public';
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username || !url.password
    || url.hostname.toLowerCase() !== target.host || port !== target.port || database !== target.database || schema !== 'public') {
    throw new Error(`${service} production database URL does not match the expected target.`);
  }
  if (service === 'catalog' && (target.database !== 'nexedu_catalog'
    || !['catalog-postgres', '127.0.0.1'].includes(target.host)
    || target.host === 'catalog-postgres' && target.port !== 5432)) {
    throw new Error('Catalog Production target must be catalog-postgres:5432/nexedu_catalog or an explicit 127.0.0.1 tunnel target.');
  }
  if (service === 'learning') {
    const endpoint = target.host.split('.')[0]!;
    const sslMode = url.searchParams.get('sslmode')?.toLowerCase();
    if (target.database !== 'nexedu_learning' || target.port !== 5432 || !target.host.endsWith('.neon.tech')
      || endpoint.endsWith('-pooler') || !['require', 'verify-ca', 'verify-full'].includes(sslMode ?? '')) {
      throw new Error('Learning Production target must be the direct Neon nexedu_learning endpoint with TLS.');
    }
  }
  return { host: target.host, port: target.port, database: target.database };
}
