import type { NextRequest } from 'next/server';
import { standaloneResearchReportPdf } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ researchTaskId: string }> },
) {
  const { researchTaskId } = await params;
  return standaloneResearchReportPdf(request, researchTaskId);
}
