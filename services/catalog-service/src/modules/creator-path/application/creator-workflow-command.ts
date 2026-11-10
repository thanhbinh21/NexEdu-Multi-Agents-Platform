import crypto from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/index.js';
import type { PrismaService } from '../../../infrastructure/database/prisma.service.js';

export function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableJsonStringify).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonStringify(record[k])}`).join(',')}}`;
}

export function hashPayload(payload: Record<string, unknown>): string {
  return crypto.createHash('sha256').update(stableJsonStringify(payload)).digest('hex');
}

export interface CreatorCommandContext {
  actorId: string;
  commandId: string;
  operation: string;
  subjectType: string;
  subjectId: string;
  courseId: string;
  payload: Record<string, unknown>;
  reason?: string | null;
  sourceFingerprint?: string | null;
  traceId?: string | null;
}

export interface CreatorCommandExecutionResult<T extends Record<string, unknown> = Record<string, unknown>> {
  result: T;
  fromState: Record<string, unknown>;
  toState: Record<string, unknown>;
}

export async function findExistingCreatorCommandReceipt<T extends Record<string, unknown>>(
  prisma: PrismaService,
  actorId: string,
  commandId: string,
  expected: { operation: string; subjectType: string; subjectId?: string; payload: Record<string, unknown> },
): Promise<{ result: T; replayed: true } | null> {
  const existing = await prisma.creatorWorkflowCommand.findUnique({
    where: {
      actorId_commandId: {
        actorId,
        commandId,
      },
    },
  });
  if (!existing) return null;
  const requestHash = hashPayload(expected.payload);
  if (
    existing.operation === expected.operation &&
    existing.subjectType === expected.subjectType &&
    (!expected.subjectId || existing.subjectId === expected.subjectId) &&
    existing.requestHash === requestHash
  ) {
    return {
      result: existing.result as unknown as T,
      replayed: true,
    };
  }
  throw new ConflictException('COMMAND_REUSED: Command ID has already been executed with different parameters');
}

export async function runCreatorWorkflowCommand<T extends Record<string, unknown>>(
  prisma: PrismaService,
  context: CreatorCommandContext,
  executionFn: (tx: Prisma.TransactionClient) => Promise<CreatorCommandExecutionResult<T>>,
): Promise<T & { replayed: boolean }> {
  const requestHash = hashPayload(context.payload);

  // Fast read check outside transaction
  const existing = await prisma.creatorWorkflowCommand.findUnique({
    where: {
      actorId_commandId: {
        actorId: context.actorId,
        commandId: context.commandId,
      },
    },
  });

  if (existing) {
    if (
      existing.operation === context.operation &&
      existing.subjectType === context.subjectType &&
      existing.subjectId === context.subjectId &&
      existing.requestHash === requestHash
    ) {
      return {
        ...(existing.result as unknown as T),
        replayed: true,
      };
    }
    throw new ConflictException(
      'COMMAND_REUSED: Command ID has already been executed with different parameters',
    );
  }

  // Execute in serializable/isolated transaction
  try {
    return await prisma.$transaction(async (tx) => {
      // Serialize same-course commands before rechecking the receipt. With READ
      // COMMITTED, a command waiting here observes the winner's committed row
      // in the next statement and returns its exact stored result.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM courses WHERE id = ${context.courseId} FOR UPDATE`;

      // Re-check for concurrent race under the shared Course lock.
      const inTxExisting = await tx.creatorWorkflowCommand.findUnique({
        where: {
          actorId_commandId: {
            actorId: context.actorId,
            commandId: context.commandId,
          },
        },
      });

      if (inTxExisting) {
        if (
          inTxExisting.operation === context.operation &&
          inTxExisting.subjectType === context.subjectType &&
          inTxExisting.subjectId === context.subjectId &&
          inTxExisting.requestHash === requestHash
        ) {
          return {
            ...(inTxExisting.result as unknown as T),
            replayed: true,
          };
        }
        throw new ConflictException(
          'COMMAND_REUSED: Command ID has already been executed with different parameters',
        );
      }

      const { result, fromState, toState } = await executionFn(tx);

      await tx.creatorWorkflowCommand.create({
        data: {
          actorId: context.actorId,
          commandId: context.commandId,
          operation: context.operation,
          subjectType: context.subjectType,
          subjectId: context.subjectId,
          courseId: context.courseId,
          requestHash,
          fromState: fromState as Prisma.InputJsonValue,
          toState: toState as Prisma.InputJsonValue,
          reason: context.reason ?? null,
          sourceFingerprint: context.sourceFingerprint ?? null,
          result: result as Prisma.InputJsonValue,
          traceId: context.traceId ?? null,
        },
      });

      return {
        ...result,
        replayed: false,
      };
    });
  } catch (err: unknown) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code: string }).code === 'P2002'
    ) {
      const raced = await prisma.creatorWorkflowCommand.findUnique({
        where: {
          actorId_commandId: {
            actorId: context.actorId,
            commandId: context.commandId,
          },
        },
      });
      if (raced) {
        if (
          raced.operation === context.operation &&
          raced.subjectType === context.subjectType &&
          raced.subjectId === context.subjectId &&
          raced.requestHash === requestHash
        ) {
          return {
            ...(raced.result as unknown as T),
            replayed: true,
          };
        }
        throw new ConflictException(
          'COMMAND_REUSED: Command ID has already been executed with different parameters',
        );
      }
    }
    throw err;
  }
}
