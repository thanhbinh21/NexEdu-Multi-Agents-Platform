import type { NextRequest } from 'next/server';
import { standaloneResearchCancel } from '@/lib/server/learning-companion-bff';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ researchTaskId: string }> },
) {
  const { researchTaskId } = await params;
  return standaloneResearchCancel(request, researchTaskId);
}
