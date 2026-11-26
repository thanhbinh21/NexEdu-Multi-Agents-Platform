import type { NextRequest } from 'next/server';
import { standaloneResearchDetail } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ researchTaskId: string }> },
) {
  const { researchTaskId } = await params;
  return standaloneResearchDetail(request, researchTaskId);
}
