import { NextResponse, type NextRequest } from 'next/server';
import { z, type ZodType } from 'zod';
import {
  cancelOperatorTaskInputSchema, confirmOperatorTaskInputSchema, respondOperatorTaskInputSchema,
  recoverOperatorTaskInputSchema, reviseOperatorProposalInputSchema, sendOperatorMessageInputSchema, startOperatorTaskInputSchema,
  type OperatorTaskView, type StartOperatorTaskInput,
} from '@lms/types';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { encodePathId, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const PRIVATE_HEADERS = { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' };
const BODY_LIMIT = 16 * 1024;
const taskIdSchema = z.string().uuid();

function invalid(message: string) {
  return NextResponse.json({ success: false, code: 400, message, data: null, trace_id: '' }, { status: 400, headers: PRIVATE_HEADERS });
}

export function validateOperatorTaskId(id: string) {
  return taskIdSchema.safeParse(id).success;
}

export function invalidOperatorTaskId() {
  return invalid('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.');
}

export function invalidOperatorRequestId() {
  return invalid('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.');
}

export async function parseOperatorBody<T>(request: NextRequest, schema: ZodType<T>): Promise<{ response: NextResponse } | { data: T }> {
  const guard = validatePersonalMutation(request);
  if (guard) return { response: guard } as const;
  const parsed = await readPersonalJson<unknown>(request, BODY_LIMIT);
  if ('response' in parsed) return { response: parsed.response } as const;
  const result = schema.safeParse(parsed.data);
  if (!result.success) return { response: invalid('Yêu cầu không hợp lệ. Vui lòng kiểm tra lại và thử lại.') } as const;
  return { data: result.data } as const;
}

export async function proxyOperator<T>(request: NextRequest, path: string, method: 'GET' | 'POST', body?: unknown): Promise<NextResponse<ApiResponse<T>>> {
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  // Commands include Owner control before the separately bounded AI admission and projection.
  const result = await callApi<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    ...(method === 'POST' ? { signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]) } : {}) }, true, undefined, expectedUserId);
  return NextResponse.json(result, { status: result.code, headers: PRIVATE_HEADERS });
}

export const operatorSchemas = {
  start: startOperatorTaskInputSchema,
  input: respondOperatorTaskInputSchema,
  message: sendOperatorMessageInputSchema,
  recover: recoverOperatorTaskInputSchema,
  proposal: reviseOperatorProposalInputSchema,
  confirm: confirmOperatorTaskInputSchema,
  cancel: cancelOperatorTaskInputSchema,
};

export type { OperatorTaskView, StartOperatorTaskInput };
export { encodePathId };
