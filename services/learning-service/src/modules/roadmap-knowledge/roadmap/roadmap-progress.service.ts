import { Injectable } from '@nestjs/common';
import { roadmapNextItem, roadmapProgressSummary } from '@lms/types';
import type { RoadmapProgressHistory, RoadmapProgressStatus, RoadmapProgressUpdate, RoadmapProgressView } from '@lms/types';
import { getPublicRoadmapCatalog } from '../clients/course-roadmap-client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

type Row = Record<string, any>;
type UpdateInput = RoadmapProgressUpdate;
const STATUSES = new Set<RoadmapProgressStatus>(['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED']);

export class RoadmapProgressError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) { super(message); this.name = 'RoadmapProgressError'; }
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function parseUpdate(value: unknown): UpdateInput {
  if (!record(value) || Object.keys(value).some(key => !['expectedRevision', 'itemId', 'status', 'cursorItemId', 'choices', 'choiceChanges', 'placementId', 'skipped', 'note'].includes(key))
    || !Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0
    || (value.itemId !== undefined && (typeof value.itemId !== 'string' || !value.itemId.trim()))
    || (value.status !== undefined && !STATUSES.has(value.status as RoadmapProgressStatus))
    || (value.cursorItemId !== undefined && value.cursorItemId !== null && (typeof value.cursorItemId !== 'string' || !value.cursorItemId.trim()))
    || (value.choices !== undefined && (!record(value.choices) || Object.entries(value.choices).some(([key, selection]) => !key || typeof selection !== 'string' || !selection)))
    || (value.choiceChanges !== undefined && (!record(value.choiceChanges) || Object.keys(value.choiceChanges).length === 0 || Object.entries(value.choiceChanges).some(([key, selection]) => !key || selection !== null && (typeof selection !== 'string' || !selection))))
    || (value.choices !== undefined && value.choiceChanges !== undefined)
    || (value.placementId !== undefined && (typeof value.placementId !== 'string' || !value.placementId.trim()))
    || (value.skipped !== undefined && typeof value.skipped !== 'boolean')
    || (value.note !== undefined && (typeof value.note !== 'string' || value.note.length > 5000))) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Thông tin tiến độ lộ trình không hợp lệ');
  }
  if ((value.itemId === undefined) !== (value.status === undefined)
    || value.itemId === undefined && value.cursorItemId === undefined && value.choices === undefined && value.choiceChanges === undefined && value.placementId === undefined) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Hãy cập nhật trạng thái Item, vị trí tiếp tục hoặc lựa chọn nhánh');
  }
  if ((value.skipped !== undefined || value.note !== undefined) && value.placementId === undefined) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Skip và ghi chú cần placementId');
  }
  if (value.placementId !== undefined && value.skipped === undefined && value.note === undefined) {
    throw new RoadmapProgressError('INVALID_INPUT', 400, 'Context cần ít nhất một thay đổi skip hoặc ghi chú');
  }
  return value as unknown as UpdateInput;
}

@Injectable()
export class RoadmapProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async getProgress(userId: string, roadmapId: string): Promise<RoadmapProgressView> {
    const snapshot = await getPublicRoadmapCatalog();
    const roadmap = snapshot.dataset.roadmaps.find(row => row.id === roadmapId && (row.status==='PREVIEW'||row.status==='SUPPORTED'));
    if (!roadmap) throw new RoadmapProgressError('ROADMAP_NOT_FOUND', 404, 'Không tìm thấy lộ trình trong danh mục hiện tại');
    const state = await this.prisma.roadmapProgressState.findUnique({ where: { userId } });
    const itemIds = [...new Set(roadmap.placements.map(placement => placement.itemId))];
    const [rows, cursor] = await Promise.all([
      this.prisma.roadmapItemProgress.findMany({ where: { userId, itemId: { in: itemIds } } }),
      this.prisma.roadmapCursor.findUnique({ where: { userId_roadmapId: { userId, roadmapId } } }),
    ]);
    return this.view(roadmap, state?.revision ?? 0, rows, cursor);
  }

  async getHistory(userId: string): Promise<RoadmapProgressHistory> {
    const snapshot = await getPublicRoadmapCatalog();
    const visible = snapshot.dataset.roadmaps.filter(row => row.status === 'PREVIEW' || row.status === 'SUPPORTED');
    const itemIds = [...new Set(visible.flatMap(roadmap => roadmap.placements.map(placement => placement.itemId)))];
    const [state, rows, cursors] = await Promise.all([
      this.prisma.roadmapProgressState.findUnique({ where: { userId } }),
      this.prisma.roadmapItemProgress.findMany({ where: { userId, itemId: { in: itemIds } } }),
      this.prisma.roadmapCursor.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, take: 20 }),
    ]);
    const byId = new Map(visible.map(roadmap => [roadmap.id, roadmap]));
    const entries = cursors.flatMap((cursor: Row) => {
      const roadmap = byId.get(cursor.roadmapId);
      if (!roadmap) return [];
      const view = this.view(roadmap, state?.revision ?? 0, rows, cursor);
      const summary = roadmapProgressSummary(roadmap, view.statuses, view.choices);
      return [{
        roadmapId: roadmap.id, slug: roadmap.slug, title: roadmap.title,
        updatedAt: new Date(cursor.updatedAt).toISOString(), cursorItemId: view.cursorItemId,
        nextItemId: roadmapNextItem(roadmap, view.statuses, view.choices, view.cursorItemId, view.skippedPlacementIds),
        choices: view.choices, summary,
      }];
    });
    return { revision: state?.revision ?? 0, entries };
  }

  async updateProgress(userId: string, roadmapId: string, rawInput: unknown): Promise<RoadmapProgressView> {
    const input = parseUpdate(rawInput);
    const snapshot = await getPublicRoadmapCatalog();
    const roadmap = snapshot.dataset.roadmaps.find(row => row.id === roadmapId && (row.status==='PREVIEW'||row.status==='SUPPORTED'));
    if (!roadmap) throw new RoadmapProgressError('ROADMAP_NOT_FOUND', 404, 'Không tìm thấy lộ trình trong danh mục hiện tại');
    const placements = new Map(roadmap.placements.map(placement => [placement.itemId, placement]));
    if (input.itemId !== undefined && !placements.has(input.itemId)) throw new RoadmapProgressError('ITEM_NOT_IN_ROADMAP', 400, 'Item không thuộc lộ trình này');
    if (input.cursorItemId !== undefined && input.cursorItemId !== null && !placements.has(input.cursorItemId)) throw new RoadmapProgressError('CURSOR_NOT_IN_ROADMAP', 400, 'Item tiếp tục không thuộc lộ trình này');
    if (input.placementId !== undefined && !roadmap.placements.some(placement => placement.id === input.placementId)) throw new RoadmapProgressError('PLACEMENT_NOT_IN_ROADMAP', 400, 'Placement không thuộc lộ trình này');
    if (input.choices !== undefined) this.validateChoices(roadmap, input.choices);
    if (input.choiceChanges !== undefined) this.validateChoiceChanges(roadmap, input.choiceChanges);

    try {
      return await this.prisma.$transaction(async tx => {
        const compound = { userId };
        await tx.roadmapProgressState.upsert({ where: compound, create: { userId, revision: 0 }, update: {} });
        const claimed = await tx.roadmapProgressState.updateMany({ where: { userId, revision: input.expectedRevision }, data: { revision: { increment: 1 } } });
        if (claimed.count !== 1) throw new RoadmapProgressError('REVISION_CONFLICT', 409, 'Tiến độ lộ trình đã thay đổi; hãy tải lại trước khi lưu');
        if (input.itemId !== undefined && input.status !== undefined) {
          const itemKey = { userId_itemId: { userId, itemId: input.itemId } };
          if (input.status === 'NOT_STARTED') await tx.roadmapItemProgress.deleteMany({ where: { userId, itemId: input.itemId } });
          else await tx.roadmapItemProgress.upsert({ where: itemKey,
            create: { userId, itemId: input.itemId, status: input.status },
            update: { status: input.status } });
        }
        if (input.cursorItemId !== undefined || input.choices !== undefined || input.choiceChanges !== undefined || input.placementId !== undefined) {
          const cursorKey = { userId_roadmapId: { userId, roadmapId } };
          const current = await tx.roadmapCursor.findUnique({ where: cursorKey });
          let choicesToWrite = input.choices;
          if (input.choiceChanges !== undefined) {
            choicesToWrite = record(current?.choices) ? { ...current!.choices } as Record<string, string> : {};
            for (const [choiceSetId, selection] of Object.entries(input.choiceChanges)) {
              if (selection === null) delete choicesToWrite[choiceSetId];
              else choicesToWrite[choiceSetId] = selection;
            }
          }
          const context = record(current?.context) ? { ...current!.context } : {};
          const skippedPlacementIds = new Set(Array.isArray(context.skippedPlacementIds) ? context.skippedPlacementIds.filter((id: unknown): id is string => typeof id === 'string') : []);
          const storedNotes = record(context.notes) ? { ...context.notes } as Record<string, unknown> : {};
          if (input.placementId !== undefined) {
            if (input.skipped === true) skippedPlacementIds.add(input.placementId);
            if (input.skipped === false) skippedPlacementIds.delete(input.placementId);
            if (input.note !== undefined) {
              if (input.note === '') delete storedNotes[input.placementId];
              else storedNotes[input.placementId] = input.note;
            }
            context.skippedPlacementIds = [...skippedPlacementIds];
            context.notes = storedNotes as any;
          }
          const data = {
            ...(input.cursorItemId === undefined ? {} : { cursorItemId: input.cursorItemId }),
            ...(choicesToWrite === undefined ? {} : { choices: choicesToWrite as any }),
            ...(input.placementId === undefined ? {} : { context: context as any }),
            revision: input.expectedRevision + 1,
          };
          if (current) await tx.roadmapCursor.update({ where: cursorKey, data });
          else await tx.roadmapCursor.create({ data: { userId, roadmapId, cursorItemId: null, choices: {}, context: {}, ...data } });
        }
        const [state, rows, cursor] = await Promise.all([
          tx.roadmapProgressState.findUnique({ where: compound }),
          tx.roadmapItemProgress.findMany({ where: { userId, itemId: { in: [...placements.keys()] } } }),
          tx.roadmapCursor.findUnique({ where: { userId_roadmapId: { userId, roadmapId } } }),
        ]);
        return this.view(roadmap, state?.revision ?? input.expectedRevision + 1, rows, cursor);
      }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });
    } catch (error) {
      if (error instanceof RoadmapProgressError) throw error;
      if (record(error) && ['P2034', 'P2002'].includes(String(error.code))) throw new RoadmapProgressError('REVISION_CONFLICT', 409, 'Tiến độ lộ trình vừa được thay đổi; hãy tải lại trước khi lưu');
      throw error;
    }
  }

  private validateChoices(roadmap: Row, choices: Record<string, string>): void {
    const groups = new Map<string,Set<string>>(roadmap.choiceSets.map((c:Row)=>[c.id,new Set<string>(c.candidates.map((v:Row)=>v.id))]));
    for (const [groupId, selected] of Object.entries(choices)) {
      if (!groups.get(groupId)?.has(selected)) throw new RoadmapProgressError('INVALID_CHOICE', 400, `Lựa chọn ${groupId} không có trong lộ trình này`);
    }
  }

  private validateChoiceChanges(roadmap: Row, changes: Record<string, string | null>): void {
    const groups = new Map<string,Set<string>>(roadmap.choiceSets.map((choice:Row)=>[choice.id,new Set<string>(choice.candidates.map((candidate:Row)=>candidate.id))]));
    for (const [groupId, selected] of Object.entries(changes)) {
      if (!groups.has(groupId) || selected !== null && !groups.get(groupId)!.has(selected)) {
        throw new RoadmapProgressError('INVALID_CHOICE', 400, `Lựa chọn ${groupId} không có trong lộ trình này`);
      }
    }
  }

  private view(roadmap: Row, stateRevision: number, rows: Row[], cursor: Row | null): RoadmapProgressView {
    const allowed = new Set(roadmap.placements.map((placement: Row) => placement.itemId));
    const statuses: Record<string, RoadmapProgressStatus> = Object.fromEntries([...allowed].map(id => [id, 'NOT_STARTED']));
    for (const row of rows) if (allowed.has(row.itemId) && STATUSES.has(row.status) && row.status !== 'NOT_STARTED') statuses[row.itemId] = row.status;
    const storedChoices=record(cursor?.choices)?cursor!.choices:{};
    const choices=Object.fromEntries(Object.entries(storedChoices).filter(([id,selected])=>roadmap.choiceSets.some((choice:Row)=>choice.id===id&&choice.candidates.some((candidate:Row)=>candidate.id===selected)))) as Record<string,string>;
    const context=record(cursor?.context)?cursor!.context:{};
    const skippedPlacementIds=Array.isArray(context.skippedPlacementIds)?[...new Set(context.skippedPlacementIds.filter((id:unknown):id is string=>typeof id==='string'&&roadmap.placements.some((placement:Row)=>placement.id===id)))] as string[]:[];
    const notes=record(context.notes)?Object.fromEntries(Object.entries(context.notes).filter(([id,note])=>roadmap.placements.some((placement:Row)=>placement.id===id)&&typeof note==='string'&&note.length<=5000)) as Record<string,string>:{};
    return { roadmapId: roadmap.id, revision: stateRevision, statuses,
      cursorItemId: allowed.has(cursor?.cursorItemId) ? cursor!.cursorItemId : null, choices, skippedPlacementIds, notes,
      evidenceType: 'SELF_REPORTED', affectsMastery: false };
  }
}
