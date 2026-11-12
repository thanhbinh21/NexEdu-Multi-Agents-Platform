import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '../../../generated/prisma/index.js';

export class PersonalRoadmapError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string, readonly data?: unknown) { super(message); this.name = 'PersonalRoadmapError'; }
}
export const PERSONAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_REVISION = 2_147_483_647;
export function personalRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).every(key => !['__proto__', 'prototype', 'constructor'].includes(key));
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (personalRecord(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
export function personalCommandHash(actor: string, operation: string, target: string | null, payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonical({ actor, operation, target, payload }))).digest('hex');
}
export function personalFingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
export interface CommandAck { planId: string; revision: number; progressRevision?: number; commandId: string; replayed: boolean }
type Receipt = { payloadHash: string; result: unknown };
type CommandResult = CommandAck & { privateData?: unknown };
export interface PersonalCommandBoundary<T> {
  beforeTransaction?(): Promise<void>;
  authorize(tx: Prisma.TransactionClient, prepared: T): Promise<void>;
  afterReceipt(tx: Prisma.TransactionClient, ack: CommandAck, prepared: T): Promise<void>;
}
function publicAck(result: CommandResult, replayed: boolean): CommandAck {
  return { planId: result.planId, revision: result.revision, ...(result.progressRevision === undefined ? {} : { progressRevision: result.progressRevision }), commandId: result.commandId, replayed };
}
function replay(receipt: Receipt, hash: string): CommandAck {
  if (receipt.payloadHash !== hash) throw new PersonalRoadmapError('COMMAND_MISMATCH', 409, 'Command đã được dùng cho yêu cầu khác');
  return publicAck(receipt.result as CommandResult, true);
}
function isTransactionConflict(error: unknown): boolean {
  if (!personalRecord(error)) return false;
  const meta = personalRecord(error.meta) ? error.meta : {};
  const cause = personalRecord(error.cause) ? error.cause : {};
  const codes = [error.code, meta.code, cause.code].map(value => String(value ?? '').toUpperCase());
  return codes.some(code => ['P2002', 'P2034', '40001', '40P01'].includes(code));
}
/** Prepare owner reads only after receipt lookup and outside the transaction. */
export async function runPersonalCommand<T = undefined>(
  prisma: PrismaClient, actor: string, operation: string, target: string | null, commandId: string,
  payload: unknown, mutation: (tx: Prisma.TransactionClient, prepared: T) => Promise<CommandResult>,
  prepare?: () => Promise<T>,
  boundary?: PersonalCommandBoundary<T>,
): Promise<CommandAck> {
  if (!PERSONAL_UUID.test(commandId)) throw new PersonalRoadmapError('INVALID_INPUT', 400, 'commandId phải là UUID');
  const key = { ownerId_commandId: { ownerId: actor, commandId } };
  const hash = personalCommandHash(actor, operation, target, payload);
  const prior = await prisma.personalRoadmapCommand.findUnique({ where: key });
  if (prior) return replay(prior, hash);
  const prepared = prepare ? await prepare() : undefined as T;
  await boundary?.beforeTransaction?.();
  try {
    return await prisma.$transaction(async tx => {
      const existing = await tx.personalRoadmapCommand.findUnique({ where: key });
      if (existing) return replay(existing, hash);
      await boundary?.authorize(tx, prepared);
      const result = await mutation(tx, prepared);
      const ack = publicAck(result, false);
      await tx.personalRoadmapCommand.create({ data: {
        ownerId: actor, commandId, planId: ack.planId, operation, payloadHash: hash,
        result: result as unknown as Prisma.InputJsonValue,
      } });
      await boundary?.afterReceipt(tx, ack, prepared);
      return ack;
    }, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 30_000 });
  } catch (error) {
    if (isTransactionConflict(error)) {
      const winner = await prisma.personalRoadmapCommand.findUnique({ where: key });
      if (winner) return replay(winner, hash);
      throw new PersonalRoadmapError('REVISION_CONFLICT', 409, 'Dữ liệu vừa thay đổi; tải lại và thử lại yêu cầu');
    }
    throw error;
  }
}
export async function lockPersonalPlan(tx: Prisma.TransactionClient, actor: string, id: string) {
  if (!PERSONAL_UUID.test(id)) throw new PersonalRoadmapError('PLAN_NOT_FOUND', 404, 'Không tìm thấy My Roadmap');
  await tx.$queryRaw`SELECT id FROM personal_roadmaps WHERE id = ${id} AND owner_id = ${actor} FOR UPDATE`;
  const plan = await tx.personalRoadmap.findFirst({ where: { id, ownerId: actor } });
  if (!plan) throw new PersonalRoadmapError('PLAN_NOT_FOUND', 404, 'Không tìm thấy My Roadmap');
  return plan;
}
export function requirePersonalRevision(actual: number, expected: number, reason = 'REVISION_CONFLICT') {
  if (actual !== expected) throw new PersonalRoadmapError(reason, 409, 'Dữ liệu đã thay đổi; so sánh với bản mới trước khi lưu');
  if (actual >= MAX_REVISION) throw new PersonalRoadmapError('REVISION_LIMIT', 409, 'Revision đã đạt giới hạn');
}
