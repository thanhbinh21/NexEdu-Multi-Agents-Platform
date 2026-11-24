import type { NextRequest } from 'next/server';
import { companionResearchCapabilities } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) {
  return companionResearchCapabilities(request);
}
