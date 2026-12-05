import type { NextRequest } from 'next/server';
import { companionPreferencesForget } from '@/lib/server/learning-companion-bff';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ preferenceId: string }> },
) {
  return companionPreferencesForget(request, (await context.params).preferenceId);
}
