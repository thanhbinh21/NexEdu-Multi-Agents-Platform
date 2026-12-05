import type { NextRequest } from 'next/server';
import { companionUnifiedList } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) {
  return companionUnifiedList(request, 'history');
}
