import type { NextRequest } from 'next/server';
import { companionRead } from '@/lib/server/learning-companion-bff';
export async function GET(request: NextRequest, context: { params: Promise<{ id: string; turnId: string }> }) {
  const { id, turnId } = await context.params;
  return companionRead(request, id, turnId);
}
