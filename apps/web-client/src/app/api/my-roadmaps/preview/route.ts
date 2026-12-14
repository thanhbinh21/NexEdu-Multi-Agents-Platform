import { NextRequest } from 'next/server';
import type { PersonalRoadmapPreview, PersonalRoadmapPreviewInput } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<PersonalRoadmapPreviewInput>(request);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<PersonalRoadmapPreview>(request, '/learning/api/my-roadmaps/preview', 'POST', parsed.data, 30_000);
}
