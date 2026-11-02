import { NextRequest } from 'next/server';
import { encodePathId, proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest, { params }: { params: Promise<{ proposalId: string }> }) {
  const { proposalId } = await params;
  return proxyPersonalApi(request, `/learning/api/my-roadmaps/proposals/${encodePathId(proposalId)}`, 'GET');
}
