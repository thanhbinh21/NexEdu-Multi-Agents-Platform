import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { encodePathId, proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const cancelSchema = z.object({ requestId: z.string().uuid() }).strict();

export async function POST(request: NextRequest, { params }: { params: Promise<{ proposalId: string }> }) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<{ requestId: string }>(request);
  if ('response' in parsed) return parsed.response;
  const body = cancelSchema.safeParse(parsed.data);
  if (!body.success) return NextResponse.json({ success: false, code: 400, message: 'Yêu cầu hủy chưa hợp lệ.', data: null, trace_id: '' }, { status: 400 });
  const { proposalId } = await params;
  return proxyPersonalApi(request, `/learning/api/my-roadmaps/proposals/${encodePathId(proposalId)}/cancel`, 'POST', body.data);
}
