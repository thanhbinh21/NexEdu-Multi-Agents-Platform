import { NextRequest } from 'next/server';
import type { SkillSupportRequestView } from '@lms/types';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest) {
  const skillLabel = request.nextUrl.searchParams.get('skillLabel');
  if (!skillLabel?.trim() || skillLabel.length > 200 || /[\u0000-\u001f\u007f]/.test(skillLabel)) {
    return Response.json({ success: false, code: 400, message: 'A valid skill label is required.', data: null, trace_id: '' }, {
      status: 400, headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' },
    });
  }
  return proxyPersonalApi<SkillSupportRequestView | null>(request,
    `/learning/api/skill-support-requests/lookup?skillLabel=${encodeURIComponent(skillLabel)}`, 'GET');
}
