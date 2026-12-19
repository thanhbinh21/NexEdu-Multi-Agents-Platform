import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  aiLearnerPreferenceConfirmV1Schema,
  aiLearnerPreferenceForgetV1Schema,
  aiPreferencesQuerySchema,
  aiProfileBatchSaveV2Schema,
  aiStudySessionCancelV1Schema,
  aiStudySessionFinishV2Schema,
  aiStudySessionHintV1Schema,
  aiStudySessionNextV2Schema,
  aiStudySessionResponseV1Schema,
  aiStudySessionRevealV1Schema,
  aiStudySessionStartRequestSchema,
  aiUnifiedCancelV1Schema,
  aiUnifiedDeleteV1Schema,
  aiUnifiedListQueryV1Schema,
  companionContextRefsSchema, revealCompanionPracticeRequestSchema,
  createCompanionConversationRequestSchema,
  acceptCompanionAccountConsentRequestSchema,
  updateCompanionConversationConsentRequestSchema,
  createCompanionTurnRequestSchema,
  cancelCompanionTurnRequestSchema,
  companionRoadmapActionRequestSchema,
  initCompanionAttachmentRequestSchema,
  completeCompanionAttachmentRequestSchema,
} from '@lms/types';
import {
  callApi,
  fetchAuthenticatedCompanionAttachment,
  uploadAuthenticatedCompanionAttachment,
} from '@/lib/server/api-client';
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
export async function companionLookupTurn(request: NextRequest, conversationId: string) {
  const params = [...request.nextUrl.searchParams.entries()];
  if (!uuid.safeParse(conversationId).success || params.length !== 1 || params[0]?.[0] !== 'requestId'
    || !uuid.safeParse(params[0][1]).success) return invalid();
  return proxy(request, `${prefix}/conversations/${conversationId}/turns?requestId=${params[0][1]}`, 'GET');
}
export async function companionCommand(request: NextRequest, kind: 'create' | 'turn' | 'cancel', conversationId?: string, turnId?: string) {
  if (kind !== 'create' && !uuid.safeParse(conversationId).success || kind === 'cancel' && !uuid.safeParse(turnId).success) return invalid();
  const schema: z.ZodType<unknown> = kind === 'create'
    ? createCompanionConversationRequestSchema
    : kind === 'turn'
      ? createCompanionTurnRequestSchema
      : cancelCompanionTurnRequestSchema;
  const parsed = await parseOperatorBody(request, schema);
  if ('response' in parsed) return parsed.response;
  const path = kind === 'create' ? '/conversations' : `/conversations/${conversationId}/turns${kind === 'cancel' ? `/${turnId}/cancel` : ''}`;
  return proxy(request, prefix + path, 'POST', parsed.data);
}
export async function companionRoadmapAction(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  const parsed = await parseOperatorBody(request, companionRoadmapActionRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/actions/roadmap`, 'POST', parsed.data);
}

export async function companionConsent(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  const parsed = await parseOperatorBody(request, updateCompanionConversationConsentRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/consent`, 'POST', parsed.data);
}
export async function companionAccountConsent(request: NextRequest) {
  const parsed = await parseOperatorBody(request, acceptCompanionAccountConsentRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/consent`, 'POST', parsed.data);
}
export async function companionRevokeAccountConsent(request: NextRequest) {
  if (request.headers.get('origin') !== (process.env.APP_ORIGIN || request.nextUrl.origin) || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') return invalid(403);
  return proxy(request, `${prefix}/consent`, 'DELETE');
}
export async function companionDelete(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  if (request.headers.get('origin') !== (process.env.APP_ORIGIN || request.nextUrl.origin) || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') return invalid(403);
  return proxy(request, `${prefix}/conversations/${conversationId}`, 'DELETE');
}

export async function companionResolveContexts(request: NextRequest) {
  const parsed = await parseOperatorBody(request, z.object({ refs: companionContextRefsSchema }).strict());
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/contexts/resolve`, 'POST', parsed.data);
}
export async function companionRevealPractice(request: NextRequest, conversationId: string, turnId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(turnId).success) return invalid();
  const parsed = await parseOperatorBody(request, revealCompanionPracticeRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/practice/${turnId}/reveal`, 'POST', parsed.data);
}

export async function companionAttachment(
  request: NextRequest,
  conversationId: string,
  attachmentId?: string,
  action?: 'upload' | 'complete' | 'content',
) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  if (attachmentId && !uuid.safeParse(attachmentId).success) return invalid();

  const method = request.method;
  const path = `/conversations/${conversationId}/attachments${attachmentId ? `/${attachmentId}${action ? `/${action}` : ''}` : ''}`;

  if (attachmentId && action === 'upload' && method === 'PUT') {
    if (request.headers.get('origin') !== (process.env.APP_ORIGIN || request.nextUrl.origin) || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') return invalid(403);
    const mimeType = request.headers.get('content-type')?.toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType ?? '')) return invalid(415);
    const contentLength = request.headers.get('content-length');
    if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > 5 * 1024 * 1024)) return invalid(413);
    if (!request.body) return invalid();
    let size = 0;
    let oversized = false;
    const body = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > 5 * 1024 * 1024) { oversized = true; throw new RangeError('Companion attachment exceeds the upload limit'); }
        controller.enqueue(chunk);
      },
    }));
    const headers = new Headers({ 'content-type': 'application/octet-stream', 'x-expected-user-id': request.headers.get('x-expected-user-id') ?? '' });
    if (contentLength) headers.set('content-length', contentLength);
    const uploadRequest = new Request(request.url, { method: 'PUT', headers, body, signal: request.signal, duplex: 'half' } as RequestInit & { duplex: 'half' });
    const response = await uploadAuthenticatedCompanionAttachment(conversationId, attachmentId, uploadRequest);
    if (oversized) return invalid(413);
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', Vary: 'Cookie, Origin' });
    const responseType = response.headers.get('content-type');
    if (responseType) responseHeaders.set('Content-Type', responseType);
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  }

  if (!attachmentId && method === 'POST') {
    const parsed = await parseOperatorBody(request, initCompanionAttachmentRequestSchema);
    if ('response' in parsed) return parsed.response;
    return proxy(request, prefix + path, 'POST', parsed.data);
  }

  if (attachmentId && action === 'complete' && method === 'POST') {
    const parsed = await parseOperatorBody(request, completeCompanionAttachmentRequestSchema);
    if ('response' in parsed) return parsed.response;
    return proxy(request, prefix + path, 'POST', parsed.data);
  }

  if (attachmentId && !action && method === 'DELETE') {
    if (request.headers.get('origin') !== (process.env.APP_ORIGIN || request.nextUrl.origin) || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
      return invalid(403);
    }
    return proxy(request, prefix + path, 'DELETE');
  }

  if (attachmentId && action === 'content' && method === 'GET') {
    const response = await fetchAuthenticatedCompanionAttachment(conversationId, attachmentId, request.signal, request.headers.get('x-expected-user-id') ?? undefined);
    const headers = new Headers({ 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', Vary: 'Cookie, Origin' });
    const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (contentType && ['image/jpeg', 'image/png', 'image/webp', 'application/json'].includes(contentType)) headers.set('Content-Type', contentType);
    return new Response(response.body, { status: response.status, headers });
  }

  if (attachmentId && !action && method === 'GET') {
    return proxy(request, prefix + path, 'GET');
  }

  return invalid();
}

const unifiedListQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.union([z.number(), z.string().regex(/^\d+$/u).transform(Number)]).optional(),
  conversationId: uuid.optional(),
  kind: z.string().optional(),
  status: z.string().optional(),
  includeActivity: z.union([z.literal('true'), z.literal('false')]).transform((value) => value === 'true').optional(),
}).strict();

export async function companionUnifiedList(request: NextRequest, target: 'history' | 'tasks') {
  const entries = Array.from(request.nextUrl.searchParams.entries());
  if (new Set(entries.map(([key]) => key)).size !== entries.length) return invalid();
  const raw = unifiedListQuerySchema.safeParse(Object.fromEntries(entries));
  if (!raw.success) return invalid();
  const parsed = aiUnifiedListQueryV1Schema.safeParse({ schemaVersion: 1, ...raw.data });
  if (!parsed.success) return invalid();
  const params = new URLSearchParams();
  if (parsed.data.cursor) params.set('cursor', parsed.data.cursor);
  if (parsed.data.limit !== undefined) params.set('limit', String(parsed.data.limit));
  if (parsed.data.conversationId) params.set('conversationId', parsed.data.conversationId);
  if (parsed.data.kind) params.set('kind', parsed.data.kind);
  if (parsed.data.status) params.set('status', parsed.data.status);
  if (parsed.data.includeActivity) params.set('includeActivity', 'true');
  const query = params.toString() ? `?${params.toString()}` : '';
  return proxy(request, `${prefix}/${target}${query}`, 'GET');
}

export async function companionStudySessionStart(request: NextRequest, conversationId: string) {
  if (!uuid.safeParse(conversationId).success) return invalid();
  const parsed = await parseOperatorBody(request, aiStudySessionStartRequestSchema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/sessions`, 'POST', parsed.data);
}

export async function companionStudySessionRead(request: NextRequest, conversationId: string, sessionId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(sessionId).success) return invalid();
  if (Array.from(request.nextUrl.searchParams.keys()).length > 0) return invalid();
  return proxy(request, `${prefix}/conversations/${conversationId}/sessions/${sessionId}`, 'GET');
}

export async function companionStudySessionCommand(
  request: NextRequest,
  conversationId: string,
  sessionId: string,
  action: 'responses' | 'hints' | 'reveal' | 'next' | 'finish' | 'cancel',
) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(sessionId).success) return invalid();
  const schema: z.ZodType<unknown> = action === 'responses'
    ? aiStudySessionResponseV1Schema
    : action === 'hints'
      ? aiStudySessionHintV1Schema
      : action === 'reveal'
        ? aiStudySessionRevealV1Schema
        : action === 'next'
          ? aiStudySessionNextV2Schema
          : action === 'finish'
            ? aiStudySessionFinishV2Schema
            : aiStudySessionCancelV1Schema;
  const parsed = await parseOperatorBody(request, schema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/sessions/${sessionId}/${action}`, 'POST', parsed.data);
}

export async function companionUnifiedTaskRead(request: NextRequest, conversationId: string, taskId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(taskId).success) return invalid();
  if (Array.from(request.nextUrl.searchParams.keys()).length > 0) return invalid();
  return proxy(request, `${prefix}/conversations/${conversationId}/tasks/${taskId}`, 'GET');
}

export async function companionUnifiedTaskCancel(request: NextRequest, conversationId: string, taskId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(taskId).success) return invalid();
  const parsed = await parseOperatorBody(request, aiUnifiedCancelV1Schema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/tasks/${taskId}/cancel`, 'POST', parsed.data);
}

export async function companionUnifiedArtifactRead(request: NextRequest, conversationId: string, artifactId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(artifactId).success) return invalid();
  if (Array.from(request.nextUrl.searchParams.keys()).length > 0) return invalid();
  return proxy(request, `${prefix}/conversations/${conversationId}/artifacts/${artifactId}`, 'GET');
}

export async function companionUnifiedArtifactDelete(request: NextRequest, conversationId: string, artifactId: string) {
  if (!uuid.safeParse(conversationId).success || !uuid.safeParse(artifactId).success) return invalid();
  const parsed = await parseOperatorBody(request, aiUnifiedDeleteV1Schema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/conversations/${conversationId}/artifacts/${artifactId}`, 'DELETE', parsed.data);
}

export async function companionMemoriesList(request: NextRequest) {
  return proxy(request, `${prefix}/memories`, 'GET');
}

export async function companionMemoriesForget(request: NextRequest, id: string) {
  if (!uuid.safeParse(id).success) return invalid();
  const parsed = aiLearnerPreferenceForgetV1Schema.safeParse({
    schemaVersion: 1, requestId: crypto.randomUUID(), expectedRevision: Number(request.nextUrl.searchParams.get('revision')),
  });
  if (!parsed.success) return invalid();
  return proxy(request, `${prefix}/memories/${id}`, 'DELETE', parsed.data);
}

export async function companionPreferencesList(request: NextRequest) {
  const entries = Array.from(request.nextUrl.searchParams.entries());
  if (entries.some(([key]) => key !== 'schemaVersion')) return invalid();
  const parsed = aiPreferencesQuerySchema.safeParse(Object.fromEntries(entries));
  if (!parsed.success) return invalid();
  const suffix = parsed.data.schemaVersion ? `?schemaVersion=${parsed.data.schemaVersion}` : '';
  return proxy(request, `${prefix}/preferences${suffix}`, 'GET');
}

export async function companionPreferencesConfirm(request: NextRequest) {
  const parsed = await parseOperatorBody(
    request,
    z.union([aiProfileBatchSaveV2Schema, aiLearnerPreferenceConfirmV1Schema]),
  );
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/preferences`, 'POST', parsed.data);
}

export async function companionPreferencesForget(request: NextRequest, preferenceId: string) {
  if (!uuid.safeParse(preferenceId).success) return invalid();
  const parsed = await parseOperatorBody(request, aiLearnerPreferenceForgetV1Schema);
  if ('response' in parsed) return parsed.response;
  return proxy(request, `${prefix}/preferences/${preferenceId}`, 'DELETE', parsed.data);
}
