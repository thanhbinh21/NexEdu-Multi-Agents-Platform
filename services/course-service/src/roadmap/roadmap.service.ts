import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type {
  KnowledgeSource, RoadmapAdminState, RoadmapCatalogSnapshot, RoadmapDataset,
  RoadmapDetailView, RoadmapDocument, RoadmapItem, RoadmapItemView, RoadmapResource,
} from '@lms/types';
import { validateRoadmapDataset } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { KnowledgeResourceMappingError, KnowledgeResourceMappingService } from '../knowledge/resource-mapping.service.js';

type Row = Record<string, any>;
type State = { id: string; catalogId: string; revision: number; publishedRevision: number | null; reviewedRevision: number | null; reviewedBy: string | null; reviewNote: string | null; editedBy: unknown; sources: unknown; resources: unknown };

export class RoadmapError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) { super(message); this.name = 'RoadmapError'; }
}

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function stringArray(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; }
function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  return `{${Object.keys(value as Row).sort().map(key => `${JSON.stringify(key)}:${stable((value as Row)[key])}`).join(',')}}`;
}
function hash(value: unknown): string { return crypto.createHash('sha256').update(stable(value)).digest('hex'); }

@Injectable()
export class RoadmapService {
  constructor(private readonly prisma: PrismaService, private readonly resourceMappings: KnowledgeResourceMappingService) {}

  async getAdminState(): Promise<RoadmapAdminState> {
    const state = await this.state(this.prisma);
    const [roadmaps, items] = await Promise.all([
      this.prisma.roadmap.findMany({ where: { archived: false }, orderBy: { id: 'asc' } }),
      this.prisma.roadmapItem.findMany({ where: { archived: false }, orderBy: { id: 'asc' } }),
    ]);
    const publications = await this.prisma.roadmapCatalogPublication.findMany({ orderBy: { catalogRevision: 'desc' }, take: 50 });
    return {
      revision: state.revision, publishedRevision: state.publishedRevision, reviewedRevision: state.reviewedRevision,
      reviewedBy: state.reviewedBy, editedBy: stringArray(state.editedBy),
      reviewNote: state.reviewNote,
      publicationHistory: publications.map(row => ({ catalogRevision: row.catalogRevision, contentHash: row.contentHash, publishedBy: row.publishedBy, publishedAt: row.publishedAt.toISOString(), editorialAudit: row.editorialAudit as { reviewedBy?: string; reviewNote?: string; editedBy?: string[] } })),
      dataset: { schemaVersion: 1, id: state.catalogId, items: items.map(row => row.document as unknown as RoadmapItem),
        roadmaps: roadmaps.map(row => row.document as unknown as RoadmapDocument), sources: state.sources as KnowledgeSource[], resources: state.resources as RoadmapResource[] },
    };
  }

  async replaceDraft(actorId: string, rawDataset: unknown, expectedRevision: number): Promise<RoadmapAdminState> {
    const dataset = this.parseDataset(rawDataset);
    await this.validatePremiumResources(dataset.resources);
    return this.write(expectedRevision, async tx => {
      const existingRoadmaps: Row[] = await tx.roadmap.findMany();
      const incomingRoadmaps = new Set(dataset.roadmaps.map(row => row.id));
      for (const row of existingRoadmaps) if (!incomingRoadmaps.has(row.id) && !row.archived) await tx.roadmap.update({ where: { id: row.id }, data: { archived: true, revision: row.revision + 1 } });
      for (const document of dataset.roadmaps) {
        const current = existingRoadmaps.find(row => row.id === document.id);
        const values = { slug: document.slug, kind: document.kind, document: document as any, archived: false, revision: (current?.revision ?? 0) + 1 };
        if (current) await tx.roadmap.update({ where: { id: document.id }, data: values });
        else await tx.roadmap.create({ data: { id: document.id, ...values } });
      }
      const existingItems: Row[] = await tx.roadmapItem.findMany();
      const incomingItems = new Set(dataset.items.map(row => row.id));
      for (const row of existingItems) if (!incomingItems.has(row.id) && !row.archived) await tx.roadmapItem.update({ where: { id: row.id }, data: { archived: true, revision: row.revision + 1 } });
      for (const document of dataset.items) {
        const current = existingItems.find(row => row.id === document.id);
        const values = { document: document as any, archived: false, revision: (current?.revision ?? 0) + 1 };
        if (current) await tx.roadmapItem.update({ where: { id: document.id }, data: values });
        else await tx.roadmapItem.create({ data: { id: document.id, ...values } });
      }
      const state = await this.bump(tx, actorId, dataset.id, dataset.sources, dataset.resources);
      return this.toAdminState(state, dataset);
    });
  }

  async review(reviewerId: string, expectedRevision: number, note: string): Promise<{ revision: number; reviewedRevision: number; reviewedBy: string; reviewNote: string }> {
    if (typeof note !== 'string' || note.trim().length < 5 || note.trim().length > 2000) throw new RoadmapError('INVALID_REVIEW', 400, 'Ghi chú kiểm duyệt phải có từ 5 đến 2000 ký tự');
    return this.write(expectedRevision, async tx => {
      const state = await this.state(tx);
      if (stringArray(state.editedBy).includes(reviewerId)) throw new RoadmapError('REVIEWER_IS_EDITOR', 403, 'Người chỉnh sửa không thể tự kiểm duyệt phiên bản này');
      const next = await tx.roadmapCatalogState.update({ where: { id: 'canonical' }, data: { reviewedRevision: state.revision, reviewedBy: reviewerId, reviewNote: note.trim() } });
      return { revision: next.revision, reviewedRevision: next.reviewedRevision, reviewedBy: reviewerId, reviewNote: note.trim() };
    });
  }

  async publish(publisherId: string, expectedRevision: number): Promise<{ catalogRevision: number; contentHash: string }> {
    return this.write(expectedRevision, async tx => {
      const state = await this.state(tx);
      if (state.publishedRevision === state.revision) {
        const existing = await tx.roadmapCatalogPublication.findUnique({ where: { catalogRevision: state.revision } });
        if (existing) return { catalogRevision: existing.catalogRevision, contentHash: existing.contentHash };
      }
      if (state.reviewedRevision !== state.revision || !state.reviewedBy) throw new RoadmapError('REVIEW_REQUIRED', 409, 'Cần kiểm duyệt đúng phiên bản hiện tại trước khi xuất bản');
      const [roadmapRows, itemRows]: [Row[], Row[]] = await Promise.all([
        tx.roadmap.findMany({ where: { archived: false }, orderBy: { id: 'asc' } }),
        tx.roadmapItem.findMany({ where: { archived: false }, orderBy: { id: 'asc' } }),
      ]);
      const dataset: RoadmapDataset = { schemaVersion: 1, id: state.catalogId, items: itemRows.map(row => row.document as unknown as RoadmapItem),
        roadmaps: roadmapRows.map(row => row.document as unknown as RoadmapDocument), sources: state.sources as KnowledgeSource[], resources: state.resources as RoadmapResource[] };
      this.parseDataset(dataset);
      await this.validatePremiumResources(dataset.resources);
      const contentHash = hash(dataset);
      await tx.roadmapCatalogPublication.create({ data: { id: crypto.randomUUID(), catalogRevision: state.revision, dataset: dataset as any, contentHash, publishedBy: publisherId,
        editorialAudit: { reviewedBy: state.reviewedBy, reviewNote: state.reviewNote, editedBy: stringArray(state.editedBy) } } });
      await tx.roadmapCatalogState.update({ where: { id: 'canonical' }, data: { publishedRevision: state.revision, editedBy: [] } });
      return { catalogRevision: state.revision, contentHash };
    });
  }

  async listPublic(query: { kind?: string; q?: string } = {}): Promise<RoadmapCatalogSnapshot> {
    const snapshot = await this.getInternalSnapshot();
    const q = query.q?.trim().toLocaleLowerCase();
    const resources = snapshot.dataset.resources.filter(resource => resource.tier === 'FREE');
    const visibleIds = new Set(resources.map(resource => resource.id));
    return { ...snapshot, dataset: { ...snapshot.dataset, resources,
      items: snapshot.dataset.items.map(item => ({ ...item, resourceIds: item.resourceIds.filter(id => visibleIds.has(id)) })),
      roadmaps: snapshot.dataset.roadmaps.filter(roadmap =>
      (!query.kind || roadmap.kind === query.kind) && (!q || [roadmap.id, roadmap.slug, roadmap.title, roadmap.description].some(value => value.toLocaleLowerCase().includes(q)))) } };
  }

  async getPublic(slug: string, revision?: number): Promise<RoadmapDetailView | null> {
    const snapshot = await this.getInternalSnapshot(revision);
    const roadmap = snapshot.dataset.roadmaps.find(item => item.slug === slug);
    if (!roadmap) return null;
    const itemIds = new Set(roadmap.placements.map(placement => placement.itemId));
    return { catalogRevision: snapshot.catalogRevision, roadmap, items: snapshot.dataset.items.filter(item => itemIds.has(item.id)) };
  }

  async getPublicItem(id: string, revision?: number): Promise<RoadmapItemView | null> {
    const snapshot = await this.getInternalSnapshot(revision);
    const item = snapshot.dataset.items.find(row => row.id === id);
    if (!item) return null;
    const resourceIds = new Set(item.resourceIds);
    const candidateResources = snapshot.dataset.resources.filter(resource => resourceIds.has(resource.id));
    const creatorResources = [];
    let creatorResourcesUnavailable = false;
    const availableResources: RoadmapResource[] = [];
    const usedSourceIds = new Set([...item.content.sourceIds, ...item.content.coreIdeas.flatMap(idea => idea.sourceIds)]);
    for (const resource of candidateResources) {
      if (resource.tier === 'FREE') {
        usedSourceIds.add(resource.sourceId);
        availableResources.push(resource);
        continue;
      }
      let option;
      try { option = await this.resourceMappings.resolvePublishedResource(resource.source, resource.creatorId); }
      catch { creatorResourcesUnavailable = true; continue; }
      if (!option) continue;
      availableResources.push(resource);
      creatorResources.push({ id: resource.id, courseId: option.courseId, courseSlug: option.courseSlug, courseTitle: option.courseTitle,
        source: resource.source, title: option.title, summary: option.summary, kind: option.kind, coverage: 'CONTEXT' as const,
        context: resource.supports, access: option.access });
    }
    return { catalogRevision: snapshot.catalogRevision, item,
      sources: snapshot.dataset.sources.filter(source => usedSourceIds.has(source.id)), resources: availableResources, creatorResources, creatorResourcesUnavailable };
  }

  async getInternalSnapshot(revision?: number): Promise<RoadmapCatalogSnapshot> {
    const state = await this.state(this.prisma);
    const requested = revision ?? state.publishedRevision;
    if (requested === null || requested === undefined) return { catalogRevision: 0, dataset: { schemaVersion: 1, id: state.catalogId, items: [], roadmaps: [], sources: [], resources: [] } };
    const publication = await this.prisma.roadmapCatalogPublication.findUnique({ where: { catalogRevision: requested } });
    if (!publication) throw new RoadmapError('PUBLICATION_NOT_FOUND', 404, 'Không tìm thấy phiên bản danh mục lộ trình đã xuất bản');
    return { catalogRevision: publication.catalogRevision, dataset: publication.dataset as unknown as RoadmapDataset };
  }

  private parseDataset(value: unknown): RoadmapDataset {
    const errors = validateRoadmapDataset(value);
    if (errors.length || !record(value)) throw new RoadmapError('INVALID_DATASET', 400, 'Dữ liệu lộ trình không hợp lệ. Hãy kiểm tra nội dung và các liên kết tài nguyên.');
    return value as unknown as RoadmapDataset;
  }

  private async validatePremiumResources(resources: RoadmapResource[]): Promise<void> {
    for (const resource of resources) if (resource.tier === 'PREMIUM') {
      let version;
      try { version = await this.resourceMappings.resolvePublishedResource(resource.source, resource.creatorId); }
      catch (error) {
        if (error instanceof KnowledgeResourceMappingError) throw new RoadmapError(error.code, error.statusCode, error.message);
        throw error;
      }
      if (!version) throw new RoadmapError('PREMIUM_RESOURCE_UNAVAILABLE', 409, `Tài nguyên Premium ${resource.id} không khả dụng trong CourseVersion được ghim`);
    }
  }

  private async write<T>(expectedRevision: number, operation: (tx: any) => Promise<T>): Promise<T> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new RoadmapError('INVALID_REVISION', 400, 'expectedRevision phải là số nguyên không âm');
    try {
      return await this.prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext('nexedu-roadmap-catalog'))");
        const state = await this.state(tx);
        if (state.revision !== expectedRevision) throw new RoadmapError('REVISION_CONFLICT', 409, 'Danh mục lộ trình đã thay đổi; hãy tải lại trước khi lưu');
        return operation(tx);
      }, { isolationLevel: 'Serializable', maxWait: 15_000, timeout: 120_000 });
    } catch (error) {
      if (record(error) && error.code === 'P2034') throw new RoadmapError('REVISION_CONFLICT', 409, 'Danh mục lộ trình vừa được thay đổi; hãy tải lại trước khi lưu');
      throw error;
    }
  }

  private async state(client: any): Promise<State> {
    return client.roadmapCatalogState.upsert({ where: { id: 'canonical' }, create: { id: 'canonical', catalogId: 'nexedu-roadmaps', revision: 0, editedBy: [], sources: [], resources: [] }, update: {} });
  }

  private async bump(client: any, actorId: string, datasetId: string, sources: KnowledgeSource[], resources: RoadmapResource[]): Promise<State> {
    const state = await this.state(client);
    const editedBy = [...new Set([...stringArray(state.editedBy), actorId])];
    return client.roadmapCatalogState.update({ where: { id: 'canonical' }, data: { revision: state.revision + 1, catalogId: datasetId, reviewedRevision: null, reviewedBy: null, reviewNote: null, editedBy, sources: sources as any, resources: resources as any } });
  }

  private toAdminState(state: State, dataset: RoadmapDataset): RoadmapAdminState {
    return { revision: state.revision, publishedRevision: state.publishedRevision, reviewedRevision: state.reviewedRevision, reviewedBy: state.reviewedBy,
      editedBy: stringArray(state.editedBy), dataset, reviewNote: state.reviewNote };
  }
}
