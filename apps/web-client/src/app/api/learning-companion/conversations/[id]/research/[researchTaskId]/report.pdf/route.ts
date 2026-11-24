import type { NextRequest } from 'next/server';
import { companionResearchReportPdf } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; researchTaskId: string }> },
) {
  const { id, researchTaskId } = await context.params;
  return companionResearchReportPdf(request, id, researchTaskId);
}
