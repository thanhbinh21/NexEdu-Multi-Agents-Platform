import type { NextRequest } from 'next/server';
import { standaloneResearchList, standaloneResearchStart } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) {
  return standaloneResearchList(request);
}

export function POST(request: NextRequest) {
  return standaloneResearchStart(request);
}
