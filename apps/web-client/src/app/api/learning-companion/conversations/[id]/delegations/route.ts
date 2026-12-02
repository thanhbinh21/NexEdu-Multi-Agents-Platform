import type { NextRequest } from 'next/server';
import { companionDelegationList } from '@/lib/server/learning-companion-bff';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return companionDelegationList(request, id);
}
