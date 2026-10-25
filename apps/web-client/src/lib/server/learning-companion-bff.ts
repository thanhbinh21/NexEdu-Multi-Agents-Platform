import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  companionContextRefSchema, revealCompanionPracticeRequestSchema,
  createCompanionConversationRequestSchema,
  createCompanionTurnRequestSchema,
  cancelCompanionTurnRequestSchema,
  createCompanionRoadmapActionRequestSchema,
} from '@lms/types';
import { callApi } from '@/lib/server/api-client';
import { parseOperatorBody } from './learning-operator-bff';

const headers = { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' };
const prefix = '/learning/api/learning-companion';
const uuid = z.string().uuid();
const querySchema = z.object({ cursor: z.string().min(1).max(512).optional(), limit: z.coerce.number().int().min(1).max(50).optional() }).strict();
function invalid(status = 400) {
  return NextResponse.json({ success: false, code: status, message: 'Yêu cầu hội thoại không hợp lệ.', data: null, trace_id: '' }, { status, headers });
}
async function proxy(request: NextRequest, path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown) {
  const result = await callApi(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, true, undefined, request.headers.get('x-expected-user-id') ?? undefined);
  return NextResponse.json(result, { status: result.code, headers });
}
export async function companionList(request: NextRequest) {
  const entries = Array.from(request.nextUrl.searchParams.entries());
  if (new Set(entries.map(([key]) => key)).size !== entries.length || !querySchema.safeParse(Object.fromEntries(entries)).success) return invalid();
  const search = request.nextUrl.search;
  return proxy(request, `${prefix}/conversations${search}`, 'GET');
}
export async function companionRead(request: NextRequest, conversationId?: string, turnId?: string) {
  if (conversationId && !uuid.safeParse(conversationId).success || turnId && !uuid.safeParse(turnId).success) return invalid();
  const entries = Array.from(request.nextUrl.searchParams.entries());
  if (new Set(entries.map(([key]) => key)).size !== entries.length || !querySchema.safeParse(Object.fromEntries(entries)).success) return invalid();
  if ((!conversationId || turnId) && entries.length) return invalid();
  const path = conversationId ? `/conversations/${conversationId}${turnId ? `/turns/${turnId}` : request.nextUrl.search}` : '/capabilities';
  return proxy(request, prefix + path, 'GET');
}
export async function companionCommand(request: NextRequest, kind: 'create' | 'turn' | 'cancel', conversationId?: string, turnId?: string) {
  if (kind !== 'create' && !uuid.safeParse(conversationId).success || kind === 'cancel' && !uuid.safeParse(turnId).success) return invalid();
  const schema = kind === 'create' ? createCompanionConversationRequestSchema : kind === 'turn' ? createCompanionTurnRequestSchema : cancelCompanionTurnRequestSchema;
  const parsed = await parseOperatorBody(request, schema);
  if ('response' in parsed) return parsed.response;
  const path = kind === 'create' ? '/conversations' : `/conversations/${conversationId}/turns${kind === 'cancel' ? `/${turnId}/cancel` : ''}`;
  return proxy(request, prefix + path, 'POST', parsed.data);
}
export async function companionRoadmapAction(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  const parsed = await parseOperatorBody(request, createCompanionRoadmapActionRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/actions/roadmap`, 'POST', parsed.data);
}
export async function companionDelete(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  if (request.headers.get('origin') !== request.nextUrl.origin || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') return invalid(403);
  return proxy(request, `${prefix}/conversations/${conversationId}`, 'DELETE');
}

export async function companionResolveContexts(request: NextRequest) {
  const parsed = await parseOperatorBody(request, z.object({refs: z.array(companionContextRefSchema).min(1).max(3)}).strict());
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/contexts/resolve`, 'POST', parsed.data);
}
export async function companionRevealPractice(request: NextRequest, conversationId: string, turnId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(turnId).success) return invalid();
  const parsed = await parseOperatorBody(request, revealCompanionPracticeRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/practice/${turnId}/reveal`, 'POST', parsed.data);
}
