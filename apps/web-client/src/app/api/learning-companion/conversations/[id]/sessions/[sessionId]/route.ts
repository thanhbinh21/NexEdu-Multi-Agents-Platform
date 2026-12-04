import type { NextRequest } from 'next/server';
import { companionStudySessionRead } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; sessionId: string }> },
) {
  const { id, sessionId } = await context.params;
  return companionStudySessionRead(request, id, sessionId);
}
