import { randomUUID } from 'node:crypto';
import type { PersonalRoadmapDocument, PersonalRoadmapLegacyPreview, PersonalRoadmapLegacyPreviewRow } from '@lms/types';
import { normalizeReturnIntent } from '@lms/types';
import type { Prisma } from '../../../generated/prisma/index.js';
import { PERSONAL_UUID, PersonalRoadmapError, personalFingerprint, personalRecord } from './personal-roadmap-command.js';
import { blankPersonalDocument } from './personal-roadmap-structure.js';

export type PersonalLegacyKind = 'GOAL_PERSONAL_PATH' | 'KNOWLEDGE_PATH';
type LegacyRow = Record<string, unknown>;
function invalid(): never { throw new PersonalRoadmapError('INVALID_REFERENCE', 400, 'Dữ liệu nguồn lịch sử không hợp lệ'); }
const stable = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9._:-]{0,159}$/i.test(value);
const safeTitle = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 200;
export function personalLegacyPreview(actor: string, kind: PersonalLegacyKind, source: LegacyRow): PersonalRoadmapLegacyPreview {
  const owner = kind === 'KNOWLEDGE_PATH' ? source.ownerId : source.userId;
  if (owner !== actor || typeof source.id !== 'string') throw new PersonalRoadmapError('PLAN_NOT_FOUND', 404, 'Không tìm thấy nguồn lịch sử');
  const snapshot = kind === 'GOAL_PERSONAL_PATH' ? source.personalPath : source.unitRefs;
  const list = kind === 'GOAL_PERSONAL_PATH' && personalRecord(snapshot) ? snapshot.items : snapshot;
  if (!Array.isArray(list) || list.length > 500) invalid();
  const title = kind === 'GOAL_PERSONAL_PATH' && personalRecord(snapshot) ? snapshot.title : source.title;
  if (!safeTitle(title)) invalid();
  const rows: PersonalRoadmapLegacyPreviewRow[] = [];
  const keys = new Set<string>();
  for (const item of list) {
    if (!personalRecord(item)) invalid();
    const refKey = kind === 'KNOWLEDGE_PATH' ? item.nodeId : item.itemId;
    if (!stable(refKey) || keys.has(refKey)) invalid();
    keys.add(refKey);
    let rowTitle: unknown = kind === 'KNOWLEDGE_PATH' ? item.title : undefined;
    if (kind === 'GOAL_PERSONAL_PATH' && personalRecord(snapshot) && personalRecord(snapshot.display)) {
      const display = snapshot.display[refKey];
      if (personalRecord(display)) rowTitle = display.title;
    }
    if (!safeTitle(rowTitle)) rowTitle = refKey;
    let legacyPath: string | undefined;
    if (kind === 'KNOWLEDGE_PATH' && PERSONAL_UUID.test(source.id) && /^[a-z0-9][a-z0-9._-]{2,119}$/i.test(refKey)) {
      legacyPath = normalizeReturnIntent(`/dashboard/knowledge-paths/${source.id}?unit=${encodeURIComponent(refKey)}`) ?? undefined;
    } else if (kind === 'GOAL_PERSONAL_PATH' && item.kind === 'KNOWLEDGE' && typeof item.unitId === 'string' && PERSONAL_UUID.test(item.unitId)
      && PERSONAL_UUID.test(source.id) && typeof item.packVersionId === 'string' && PERSONAL_UUID.test(item.packVersionId)) {
      legacyPath = normalizeReturnIntent(`/learn/unit/${item.unitId}?goalPlanId=${source.id}&versionId=${item.packVersionId}`) ?? undefined;
    }
    // Creator resource/course slugs are not present authoritatively in local JSON.
    // Keep such rows legacy-only rather than inventing a deep link or consulting V1.
    rows.push({ legacyRefKey: refKey, title: rowTitle as string, ...(legacyPath ? { legacyPath } : {}), resolution: 'UNMAPPED' });
  }
  const revision = kind === 'KNOWLEDGE_PATH' ? source.revision : source.personalPathRevision;
  if (!Number.isSafeInteger(revision) || Number(revision) < 0) invalid();
  return { source: { kind, id: source.id, title, revision: revision as number }, rows,
    sourceFingerprint: personalFingerprint({ kind, id: source.id, revision, title, snapshot }),
  };
}
export async function readPersonalLegacy(tx: Prisma.TransactionClient, actor: string, source: { kind: PersonalLegacyKind; id: string }): Promise<PersonalRoadmapLegacyPreview> {
  if (!personalRecord(source) || !['KNOWLEDGE_PATH', 'GOAL_PERSONAL_PATH'].includes(source.kind) || !stable(source.id)) invalid();
  const row = source.kind === 'KNOWLEDGE_PATH'
    ? await tx.knowledgeLearningPath.findFirst({ where: { id: source.id, ownerId: actor }, select: { id: true, ownerId: true, title: true, revision: true, unitRefs: true } })
    : await tx.goalPlan.findFirst({ where: { id: source.id, userId: actor }, select: { id: true, userId: true, personalPath: true, personalPathRevision: true } });
  if (!row) throw new PersonalRoadmapError('PLAN_NOT_FOUND', 404, 'Không tìm thấy nguồn lịch sử');
  return personalLegacyPreview(actor, source.kind, row);
}
export function composePersonalLegacy(preview: PersonalRoadmapLegacyPreview, mappings: { legacyRefKey: string; canonicalItemId: string }[], links: string[], visible: Set<string>): PersonalRoadmapDocument {
  if (!Array.isArray(mappings) || !Array.isArray(links) || mappings.length > 500 || links.length > 500) invalid();
  const rows = new Map(preview.rows.map(r => [r.legacyRefKey, r]));
  const mapped = new Map<string, string>();
  for (const mapping of mappings) {
    if (!personalRecord(mapping) || Object.keys(mapping).some(k => !['legacyRefKey', 'canonicalItemId'].includes(k)) || !rows.has(mapping.legacyRefKey) || mapped.has(mapping.legacyRefKey)
      || !visible.has(mapping.canonicalItemId)) invalid();
    mapped.set(mapping.legacyRefKey, mapping.canonicalItemId);
  }
  if (new Set(links).size !== links.length || links.some(key => !rows.has(key) || !rows.get(key)!.legacyPath || mapped.has(key))) invalid();
  const doc = blankPersonalDocument();
  const provenance: { legacyRefKey: string; placementId?: string }[] = [];
  const placed = new Set<string>();
  for (const row of preview.rows) {
    const itemId = mapped.get(row.legacyRefKey);
    let placementId: string | undefined;
    if (itemId) {
      placementId = `canonical.${itemId}`;
      if (!placed.has(placementId)) {
        doc.placements.push({ id: placementId, ref: { kind: 'CANONICAL', itemId }, groupId: doc.groups[0].id, order: doc.placements.length, importance: 'REQUIRED', context: '' });
        placed.add(placementId);
      }
    } else if (links.includes(row.legacyRefKey)) {
      const id = randomUUID(); placementId = `private.${id}`;
      doc.privateItems.push({ id, title: row.title, description: 'Liên kết lịch sử; không chuyển đổi evidence hoặc tiến độ.', link: { kind: 'HISTORICAL', path: row.legacyPath! } });
      doc.placements.push({ id: placementId, ref: { kind: 'PRIVATE', privateItemId: id }, groupId: doc.groups[0].id, order: doc.placements.length, importance: 'OPTIONAL', context: '' });
    }
    provenance.push({ legacyRefKey: row.legacyRefKey, ...(placementId ? { placementId } : {}) });
  }
  doc.legacyImport = { kind: preview.source.kind, sourceId: preview.source.id, sourceFingerprint: preview.sourceFingerprint, rows: provenance };
  return doc;
}
