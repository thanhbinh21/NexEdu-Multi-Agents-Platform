import { NextRequest } from 'next/server';
import type { PersonalRoadmapLegacySource } from '@lms/types';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest) {
  const query = new URLSearchParams();
  const search = request.nextUrl.searchParams.get('q');
  if (search) query.set('q', search.slice(0, 120));
  return proxyPersonalApi<PersonalRoadmapLegacySource[]>(request, `/learning/api/my-roadmaps/legacy-sources${query.size ? `?${query}` : ''}`, 'GET');
}
