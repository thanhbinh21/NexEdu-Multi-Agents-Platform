import type { NextRequest } from 'next/server';
import { companionResearchCancel } from '@/lib/server/learning-companion-bff';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; researchTaskId: string }> },
) {
  const { id, researchTaskId } = await context.params;
  return companionResearchCancel(request, id, researchTaskId);
}
