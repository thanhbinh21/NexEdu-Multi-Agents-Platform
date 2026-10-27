import type { NextRequest } from 'next/server';
import { companionRevealPractice } from '@/lib/server/learning-companion-bff';
export async function POST(request: NextRequest, context: {params: Promise<{id: string; turnId: string}>}) {
  const {id, turnId} = await context.params; return companionRevealPractice(request, id, turnId);
}
