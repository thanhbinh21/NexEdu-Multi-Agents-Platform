import { NextRequest } from 'next/server';
import type { PersonalRoadmapItemView } from '@lms/types';
import { encodePathId, proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; placementId: string }> }) {
  const { id, placementId } = await params;
  return proxyPersonalApi<PersonalRoadmapItemView>(request, `/learning/api/my-roadmaps/${encodePathId(id)}/items/${encodePathId(placementId)}`, 'GET');
}
