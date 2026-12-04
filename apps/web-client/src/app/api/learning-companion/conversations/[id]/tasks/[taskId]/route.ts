import type { NextRequest } from 'next/server';
import { companionUnifiedTaskRead } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; taskId: string }> },
) {
  const { id, taskId } = await context.params;
  return companionUnifiedTaskRead(request, id, taskId);
}
