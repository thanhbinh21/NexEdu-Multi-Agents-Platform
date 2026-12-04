import type { NextRequest } from 'next/server';
import { companionStudySessionCommand } from '@/lib/server/learning-companion-bff';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; sessionId: string }> },
) {
  const { id, sessionId } = await context.params;
  return companionStudySessionCommand(request, id, sessionId, 'responses');
}
