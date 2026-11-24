import type { NextRequest } from 'next/server';
import { companionResearchList, companionResearchStart } from '@/lib/server/learning-companion-bff';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return companionResearchList(request, (await context.params).id);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return companionResearchStart(request, (await context.params).id);
}
