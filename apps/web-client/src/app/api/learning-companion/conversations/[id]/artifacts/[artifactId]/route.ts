import type { NextRequest } from 'next/server';
import { companionUnifiedArtifactDelete, companionUnifiedArtifactRead } from '@/lib/server/learning-companion-bff';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; artifactId: string }> },
) {
  const { id, artifactId } = await context.params;
  return companionUnifiedArtifactRead(request, id, artifactId);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; artifactId: string }> },
) {
  const { id, artifactId } = await context.params;
  return companionUnifiedArtifactDelete(request, id, artifactId);
}
