import { NextRequest } from 'next/server';
import type { PersonalProgressView, PersonalRoadmapProgressInput } from '@lms/types';
import { encodePathId, proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyPersonalApi<PersonalProgressView>(request, `/learning/api/my-roadmaps/${encodePathId(id)}/progress`, 'GET');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<PersonalRoadmapProgressInput>(request);
  if ('response' in parsed) return parsed.response;
  const { id } = await params;
  return proxyPersonalApi(request, `/learning/api/my-roadmaps/${encodePathId(id)}/progress`, 'PUT', parsed.data);
}
