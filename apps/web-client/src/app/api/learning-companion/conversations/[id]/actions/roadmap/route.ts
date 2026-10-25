import type { NextRequest } from 'next/server';
import { companionRoadmapAction } from '@/lib/server/learning-companion-bff';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return companionRoadmapAction(request, id);
}
