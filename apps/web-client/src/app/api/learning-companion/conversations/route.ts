import type { NextRequest } from 'next/server';
import { companionCommand, companionList } from '@/lib/server/learning-companion-bff';

export function GET(request: NextRequest) { return companionList(request); }
export function POST(request: NextRequest) { return companionCommand(request, 'create'); }
