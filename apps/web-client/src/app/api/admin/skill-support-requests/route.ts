import { NextRequest } from 'next/server';
import type { AdminSkillSupportRequestPage, SkillSupportRequestStatus } from '@lms/types';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

const statuses = new Set<SkillSupportRequestStatus>(['OPEN', 'RESOLVED', 'CLOSED']);

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get('status');
  const page = request.nextUrl.searchParams.get('page');
  const pageSize = request.nextUrl.searchParams.get('pageSize');
  const search = request.nextUrl.searchParams.get('search');
  if (status && !statuses.has(status as SkillSupportRequestStatus)
    || page !== null && (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)))
    || pageSize !== null && (!/^[1-9]\d*$/.test(pageSize) || !Number.isSafeInteger(Number(pageSize)) || Number(pageSize) > 100)
    || search !== null && (search.length > 100 || /[\u0000-\u001f\u007f]/.test(search))) {
    return Response.json({ success: false, code: 400, message: 'Invalid support request query.', data: null, trace_id: '' }, { status: 400, headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' } });
  }
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (page) query.set('page', page);
  if (pageSize) query.set('pageSize', pageSize);
  if (search) query.set('search', search);
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return proxyPersonalApi<AdminSkillSupportRequestPage>(request, `/learning/api/admin/skill-support-requests${suffix}`, 'GET');
}
