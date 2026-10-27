import { NextRequest } from 'next/server';
import type { PersonalRoadmapCommandAck, PersonalRoadmapLifecycleInput } from '@lms/types';
import { encodePathId, proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<PersonalRoadmapLifecycleInput>(request);
  if ('response' in parsed) return parsed.response;
  const { id } = await params;
  return proxyPersonalApi<PersonalRoadmapCommandAck>(request, `/learning/api/my-roadmaps/${encodePathId(id)}/archive`, 'POST', parsed.data);
}
