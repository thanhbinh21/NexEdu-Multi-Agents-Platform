import { NextRequest } from 'next/server';
import type {
  AdminSkillSupportRequestPage,
  SkillSupportRequestFilterStatus,
  SkillSupportRequestSource,
} from '@lms/types';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

const statuses = new Set<SkillSupportRequestFilterStatus>([
  'ALL',
  'OPEN',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'LINKED',
  'REJECTED',
]);
const sources = new Set<SkillSupportRequestSource | 'ALL'>([
  'ALL',
  'AI',
  'CV_JD',
  'CAREER',
  'MY_ROADMAP',
  'OTHER',
]);

function isValidIsoDate(value: string | null): boolean {
  if (!value) return true;
  return Number.isFinite(Date.parse(value));
}

export async function GET(request: NextRequest) {
  const status = request.nextUrl.searchParams.get('status');
  const source = request.nextUrl.searchParams.get('source');
  const from = request.nextUrl.searchParams.get('from');
  const to = request.nextUrl.searchParams.get('to');
  const page = request.nextUrl.searchParams.get('page');
  const pageSize = request.nextUrl.searchParams.get('pageSize');
  const search = request.nextUrl.searchParams.get('search');

  const fromMs = from ? Date.parse(from) : NaN;
  const toMs = to ? Date.parse(to) : NaN;
  const invalidDateRange = !isValidIsoDate(from)
    || !isValidIsoDate(to)
    || Boolean(from && to && fromMs >= toMs);

  if (
    (status && !statuses.has(status as SkillSupportRequestFilterStatus))
    || (source && !sources.has(source as SkillSupportRequestSource | 'ALL'))
    || invalidDateRange
    || (page !== null && (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page))))
    || (pageSize !== null && (!/^[1-9]\d*$/.test(pageSize) || !Number.isSafeInteger(Number(pageSize)) || Number(pageSize) > 50))
    || (search !== null && (search.length > 100 || /[\u0000-\u001f\u007f]/.test(search)))
  ) {
    return Response.json(
      { success: false, code: 400, message: 'Invalid support request query.', data: null, trace_id: '' },
      { status: 400, headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' } },
    );
  }

  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (source) query.set('source', source);
  if (from) query.set('from', from);
  if (to) query.set('to', to);
  if (page) query.set('page', page);
  if (pageSize) query.set('pageSize', pageSize);
  if (search) query.set('search', search);
  const queryString = query.toString();
  const suffix = queryString ? `?${queryString}` : '';
  return proxyPersonalApi<AdminSkillSupportRequestPage>(request, `/learning/api/admin/skill-support-requests${suffix}`, 'GET');
}
