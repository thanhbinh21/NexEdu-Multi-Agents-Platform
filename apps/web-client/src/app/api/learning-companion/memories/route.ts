import type { NextRequest } from 'next/server';
import { companionMemoriesList } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) {
  return companionMemoriesList(request);
}
