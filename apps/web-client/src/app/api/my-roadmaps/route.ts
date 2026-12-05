import { NextRequest } from 'next/server';
import type { PersonalRoadmapCreateInput, PersonalRoadmapListResult } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest) {
  const query = new URLSearchParams();
  for (const key of ['status', 'origin', 'page', 'pageSize', 'search']) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) query.set(key, value);
  }
  return proxyPersonalApi<PersonalRoadmapListResult>(request, `/learning/api/my-roadmaps${query.size ? `?${query}` : ''}`, 'GET');
}

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<PersonalRoadmapCreateInput>(request);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi(request, '/learning/api/my-roadmaps', 'POST', parsed.data);
}
