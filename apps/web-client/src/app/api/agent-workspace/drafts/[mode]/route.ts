import { NextRequest, NextResponse } from 'next/server';
import { AGENT_WORKSPACE_COMPANION_DRAFT_SAVE_MAX_BYTES, deleteAgentWorkspaceDraftInputSchema, saveAgentWorkspaceDraftInputSchema, type AgentWorkspaceDraftView } from '@lms/types';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const headers = { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' };
const modePath = (mode: string) => mode === 'companion' || mode === 'operator' ? mode : null;
const error = (status: number, message: string) => NextResponse.json({ success: false, code: status, message, data: null, trace_id: '' }, { status, headers });

async function proxy(request: NextRequest, mode: 'companion' | 'operator', method: 'GET' | 'POST' | 'DELETE', body?: unknown) {
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  const result = await callApi<AgentWorkspaceDraftView>(`/learning/api/agent-workspace/drafts/${mode}`, {
    method, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, true, undefined, expectedUserId);
  return NextResponse.json(result satisfies ApiResponse<AgentWorkspaceDraftView>, { status: result.code, headers });
}

export async function GET(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
  const mode = modePath((await context.params).mode);
  if (!mode || request.nextUrl.searchParams.size) return error(400, 'Yêu cầu bản nháp không hợp lệ.');
  return proxy(request, mode, 'GET');
}

async function mutate(request: NextRequest, context: { params: Promise<{ mode: string }> }, method: 'POST' | 'DELETE') {
  const mode = modePath((await context.params).mode);
  if (!mode || request.nextUrl.searchParams.size) return error(400, 'Yêu cầu bản nháp không hợp lệ.');
  const guard = validatePersonalMutation(request);
  if (guard) return guard;
  const parsed = await readPersonalJson<unknown>(request,
    method === 'POST' && mode === 'companion' ? AGENT_WORKSPACE_COMPANION_DRAFT_SAVE_MAX_BYTES : 16 * 1024);
  if ('response' in parsed) return parsed.response;
  if (method === 'POST') {
    const result = saveAgentWorkspaceDraftInputSchema.safeParse(parsed.data);
    if (!result.success || result.data.content.mode.toLowerCase() !== mode) {
      return error(400, 'Yêu cầu bản nháp không hợp lệ.');
    }
    return proxy(request, mode, method, result.data);
  }
  const result = deleteAgentWorkspaceDraftInputSchema.safeParse(parsed.data);
  if (!result.success) return error(400, 'Yêu cầu bản nháp không hợp lệ.');
  return proxy(request, mode, method, result.data);
}

export async function POST(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
  return mutate(request, context, 'POST');
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
  return mutate(request, context, 'DELETE');
}
