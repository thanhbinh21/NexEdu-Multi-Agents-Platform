import { NextRequest } from 'next/server';
import { encodePathId, proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest, { params }: { params: Promise<{ turnId: string }> }) {
  const { turnId } = await params;
  return proxyPersonalApi(request, `/learning/api/my-roadmaps/proposals/by-turn/${encodePathId(turnId)}`, 'GET');
}
