import { Injectable } from '@nestjs/common';
import type { RoadmapProgressStatus, RoadmapProgressView } from '@lms/types';
import { getRoadmapCatalogSnapshot } from './course-roadmap-client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Row = Record<string, any>;
type UpdateInput = {
  catalogRevision: number;
  expectedRevision: number;
  itemId?: string;
  status?: RoadmapProgressStatus;
  cursorItemId?: string | null;
  choices?: Record<string, string>;
};
const STATUSES = new Set<RoadmapProgressStatus>(['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED']);

export class RoadmapProgressError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) { super(message); this.name = 'RoadmapProgressError'; }
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function parseUpdate(value: unknown): UpdateInput {
  if (!record(value) || Object.keys(value).some(key => !['catalogRevision', 'expectedRevision', 'itemId', 'status', 'cursorItemId', 'choices'].includes(key))
    || !Number.isSafeInteger(value.catalogRevision) || Number(value.catalogRevision) < 1
    || !Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0
    || (value.itemId !== undefined && (typeof value.itemId !== 'string' || !value.itemId.trim()))
    || (value.status !== undefined && !STATUSES.has(value.status as RoadmapProgressStatus))
    || (value.cursorItemId !== undefined && value.cursorItemId !== null && (typeof value.cursorItemId !== 'string' || !value.cursorItemId.trim()))
    || (value.choices !== undefined && (!record(value.choices) || Object.entries(value.choices).some(([key, selection]) => !key || typeof selection !== 'string' || !selection)))) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Thông tin tiến độ lộ trình không hợp lệ');
  }
  if ((value.itemId === undefined) !== (value.status === undefined)
    || value.itemId === undefined && value.cursorItemId === undefined && value.choices === undefined) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Hãy cập nhật trạng thái Item, vị trí tiếp tục hoặc lựa chọn nhánh');
  }
  return value as unknown as UpdateInput;
}

@Injectable()
export class RoadmapProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async getProgress(userId: string, roadmapId: string, revision?: number): Promise<RoadmapProgressView> {
    const snapshot = await getRoadmapCatalogSnapshot(revision);
    const roadmap = snapshot.dataset.roadmaps.find(row => row.id === roadmapId);
    if (!roadmap) throw new RoadmapProgressError('ROADMAP_NOT_FOUND', 404, 'Không tìm thấy lộ trình trong phiên bản danh mục này');
    const state = await this.prisma.roadmapProgressState.findUnique({ where: { userId_catalogRevision: { userId, catalogRevision: snapshot.catalogRevision } } });
    const [rows, cursor] = await Promise.all([
      this.prisma.roadmapItemProgress.findMany({ where: { userId, catalogRevision: snapshot.catalogRevision } }),
      this.prisma.roadmapCursor.findUnique({ where: { userId_catalogRevision_roadmapId: { userId, catalogRevision: snapshot.catalogRevision, roadmapId } } }),
    ]);
    return this.view(snapshot.catalogRevision, roadmap, state?.revision ?? 0, rows, cursor);
  }

  async updateProgress(userId: string, roadmapId: string, rawInput: unknown): Promise<RoadmapProgressView> {
    const input = parseUpdate(rawInput);
    const snapshot = await getRoadmapCatalogSnapshot(input.catalogRevision);
    const roadmap = snapshot.dataset.roadmaps.find(row => row.id === roadmapId);
    if (!roadmap) throw new RoadmapProgressError('ROADMAP_NOT_FOUND', 404, 'Không tìm thấy lộ trình trong phiên bản danh mục này');
    const placements = new Map(roadmap.placements.map(placement => [placement.itemId, placement]));
    if (input.itemId !== undefined && !placements.has(input.itemId)) throw new RoadmapProgressError('ITEM_NOT_IN_ROADMAP', 400, 'Item không thuộc lộ trình này');
    if (input.cursorItemId !== undefined && input.cursorItemId !== null && !placements.has(input.cursorItemId)) throw new RoadmapProgressError('CURSOR_NOT_IN_ROADMAP', 400, 'Item tiếp tục không thuộc lộ trình này');
    if (input.choices !== undefined) this.validateChoices(roadmap, input.choices, placements);

    try {
      return await this.prisma.$transaction(async tx => {
        const compound = { userId_catalogRevision: { userId, catalogRevision: input.catalogRevision } };
        await tx.roadmapProgressState.upsert({ where: compound, create: { userId, catalogRevision: input.catalogRevision, revision: 0 }, update: {} });
        const claimed = await tx.roadmapProgressState.updateMany({ where: { userId, catalogRevision: input.catalogRevision, revision: input.expectedRevision }, data: { revision: { increment: 1 } } });
        if (claimed.count !== 1) throw new RoadmapProgressError('REVISION_CONFLICT', 409, 'Tiến độ lộ trình đã thay đổi; hãy tải lại trước khi lưu');
        if (input.itemId !== undefined && input.status !== undefined) {
          const itemKey = { userId_catalogRevision_itemId: { userId, catalogRevision: input.catalogRevision, itemId: input.itemId } };
          if (input.status === 'NOT_STARTED') await tx.roadmapItemProgress.deleteMany({ where: { userId, catalogRevision: input.catalogRevision, itemId: input.itemId } });
          else await tx.roadmapItemProgress.upsert({ where: itemKey,
            create: { userId, catalogRevision: input.catalogRevision, itemId: input.itemId, status: input.status },
            update: { status: input.status } });
        }
        if (input.cursorItemId !== undefined || input.choices !== undefined) {
          const cursorKey = { userId_catalogRevision_roadmapId: { userId, catalogRevision: input.catalogRevision, roadmapId } };
          const current = await tx.roadmapCursor.findUnique({ where: cursorKey });
          const data = {
            ...(input.cursorItemId === undefined ? {} : { cursorItemId: input.cursorItemId }),
            ...(input.choices === undefined ? {} : { choices: input.choices as any }),
            revision: input.expectedRevision + 1,
          };
          if (current) await tx.roadmapCursor.update({ where: cursorKey, data });
          else await tx.roadmapCursor.create({ data: { userId, catalogRevision: input.catalogRevision, roadmapId, cursorItemId: null, choices: {}, ...data } });
        }
        const [state, rows, cursor] = await Promise.all([
          tx.roadmapProgressState.findUnique({ where: compound }),
          tx.roadmapItemProgress.findMany({ where: { userId, catalogRevision: input.catalogRevision } }),
          tx.roadmapCursor.findUnique({ where: { userId_catalogRevision_roadmapId: { userId, catalogRevision: input.catalogRevision, roadmapId } } }),
        ]);
        return this.view(snapshot.catalogRevision, roadmap, state?.revision ?? input.expectedRevision + 1, rows, cursor);
      }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });
    } catch (error) {
      if (error instanceof RoadmapProgressError) throw error;
      if (record(error) && ['P2034', 'P2002'].includes(String(error.code))) throw new RoadmapProgressError('REVISION_CONFLICT', 409, 'Tiến độ lộ trình vừa được thay đổi; hãy tải lại trước khi lưu');
      throw error;
    }
  }

  private validateChoices(roadmap: Row, choices: Record<string, string>, placements: Map<string, Row>): void {
    const groups = new Map<string, Set<string>>();
    for (const placement of placements.values()) if (placement.alternativeGroup) {
      const allowed = groups.get(placement.alternativeGroup) ?? new Set<string>();
      allowed.add(placement.branchId ?? placement.itemId);
      groups.set(placement.alternativeGroup, allowed);
    }
    for (const [groupId, selected] of Object.entries(choices)) {
      if (!groups.get(groupId)?.has(selected)) throw new RoadmapProgressError('INVALID_CHOICE', 400, `Lựa chọn ${groupId} không có trong lộ trình này`);
    }
  }

  private view(revision: number, roadmap: Row, stateRevision: number, rows: Row[], cursor: Row | null): RoadmapProgressView {
    const allowed = new Set(roadmap.placements.map((placement: Row) => placement.itemId));
    const statuses: Record<string, RoadmapProgressStatus> = Object.fromEntries([...allowed].map(id => [id, 'NOT_STARTED']));
    for (const row of rows) if (allowed.has(row.itemId) && STATUSES.has(row.status) && row.status !== 'NOT_STARTED') statuses[row.itemId] = row.status;
    return { catalogRevision: revision, roadmapId: roadmap.id, revision: stateRevision, statuses,
      cursorItemId: cursor?.cursorItemId ?? null, choices: record(cursor?.choices) ? cursor!.choices as Record<string, string> : {},
      evidenceType: 'SELF_REPORTED', affectsMastery: false };
  }
}
