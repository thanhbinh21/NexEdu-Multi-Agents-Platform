import type { NextRequest } from 'next/server';
import { companionUnifiedTaskCancel } from '@/lib/server/learning-companion-bff';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; taskId: string }> },
) {
  const { id, taskId } = await context.params;
  return companionUnifiedTaskCancel(request, id, taskId);
}
