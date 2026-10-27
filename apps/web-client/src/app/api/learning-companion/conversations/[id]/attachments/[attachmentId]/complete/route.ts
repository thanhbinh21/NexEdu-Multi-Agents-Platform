import type { NextRequest } from 'next/server';
import { companionAttachment } from '@/lib/server/learning-companion-bff';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string; attachmentId: string }> }) {
  const { id, attachmentId } = await context.params;
  return companionAttachment(request, id, attachmentId, 'complete');
}
