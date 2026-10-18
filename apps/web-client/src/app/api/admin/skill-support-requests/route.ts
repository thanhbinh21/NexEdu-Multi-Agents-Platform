import { NextRequest } from 'next/server';
import type { AdminSkillSupportRequestView, SkillSupportRequestStatus } from '@lms/types';
import { proxyPersonalApi } from '@/lib/personal-roadmap-bff';

const statuses = new Set<SkillSupportRequestStatus>(['OPEN', 'RESOLVED', 'CLOSED']);

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get('status');
  if (status && !statuses.has(status as SkillSupportRequestStatus)) {
    return Response.json({ success: false, code: 400, message: 'Invalid request status.', data: null, trace_id: '' }, { status: 400, headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' } });
  }
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return proxyPersonalApi<AdminSkillSupportRequestView[]>(request, `/learning/api/admin/skill-support-requests${query}`, 'GET');
}
