import type { NextRequest } from 'next/server';
import { companionCommand } from '@/lib/server/learning-companion-bff';
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) { return companionCommand(request, 'turn', (await context.params).id); }
