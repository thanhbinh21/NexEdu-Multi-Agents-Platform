import type { NextRequest } from 'next/server';
import { companionPreferencesConfirm, companionPreferencesList } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) {
  return companionPreferencesList(request);
}

export function POST(request: NextRequest) {
  return companionPreferencesConfirm(request);
}
