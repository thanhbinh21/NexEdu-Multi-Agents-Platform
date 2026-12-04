import type { NextRequest } from 'next/server';
import { companionStudySessionStart } from '@/lib/server/learning-companion-bff';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return companionStudySessionStart(request, (await context.params).id);
}
