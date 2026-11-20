import type { NextRequest } from 'next/server';
import { companionCommand, companionLookupTurn } from '@/lib/server/learning-companion-bff';
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) { return companionLookupTurn(request, (await context.params).id); }
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) { return companionCommand(request, 'turn', (await context.params).id); }
