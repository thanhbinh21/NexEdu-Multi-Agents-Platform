import type { NextRequest } from 'next/server';
import { companionConsent } from '@/lib/server/learning-companion-bff';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return companionConsent(request, id);
}
