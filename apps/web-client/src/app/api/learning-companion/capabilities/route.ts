import type { NextRequest } from 'next/server';
import { companionRead } from '@/lib/server/learning-companion-bff';
export function GET(request: NextRequest) { return companionRead(request); }
