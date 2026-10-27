import type { NextRequest } from 'next/server';
import { companionAttachment } from '@/lib/server/learning-companion-bff';

type Context = { params: Promise<{ id: string; attachmentId: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { id, attachmentId } = await context.params;
  return companionAttachment(request, id, attachmentId);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id, attachmentId } = await context.params;
  return companionAttachment(request, id, attachmentId);
}

