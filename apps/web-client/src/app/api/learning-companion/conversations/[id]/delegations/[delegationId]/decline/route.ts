import type { NextRequest } from 'next/server';
import { companionDelegationDecline } from '@/lib/server/learning-companion-bff';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; delegationId: string }> },
) {
  const { id, delegationId } = await context.params;
  return companionDelegationDecline(request, id, delegationId);
}
