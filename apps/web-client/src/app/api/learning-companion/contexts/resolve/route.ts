import type { NextRequest } from 'next/server';
import { companionResolveContexts } from '@/lib/server/learning-companion-bff';
export function POST(request: NextRequest) { return companionResolveContexts(request); }
