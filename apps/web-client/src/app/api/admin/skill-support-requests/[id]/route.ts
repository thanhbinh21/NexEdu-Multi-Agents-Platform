import { NextRequest } from 'next/server';
import type { AdminSkillSupportRequestView, SkillSupportRequestTriageInput } from '@lms/types';
import { encodePathId, proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const MAX_TRIAGE_BODY_BYTES = 8 * 1024;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<SkillSupportRequestTriageInput>(request, MAX_TRIAGE_BODY_BYTES);
  if ('response' in parsed) return parsed.response;
  const { id } = await params;
  return proxyPersonalApi<AdminSkillSupportRequestView>(request, `/learning/api/admin/skill-support-requests/${encodePathId(id)}`, 'PATCH', parsed.data);
}
