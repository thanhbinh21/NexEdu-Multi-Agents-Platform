import { NextRequest } from 'next/server';
import type { SkillSupportRequestInput, SkillSupportRequestView } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const MAX_SUPPORT_BODY_BYTES = 8 * 1024;

export async function GET(request: NextRequest) {
  return proxyPersonalApi<SkillSupportRequestView[]>(request, '/learning/api/skill-support-requests', 'GET');
}

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<SkillSupportRequestInput>(request, MAX_SUPPORT_BODY_BYTES);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<SkillSupportRequestView>(request, '/learning/api/skill-support-requests', 'POST', parsed.data);
}
