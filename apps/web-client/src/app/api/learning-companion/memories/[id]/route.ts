import type { NextRequest } from 'next/server';
import { companionMemoriesForget } from '@/lib/server/learning-companion-bff';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return companionMemoriesForget(request, (await context.params).id);
}
