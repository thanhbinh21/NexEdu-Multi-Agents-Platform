import type { NextRequest } from 'next/server';
import { companionRead, companionDelete } from '@/lib/server/learning-companion-bff';
type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, context: Context) { return companionRead(request, (await context.params).id); }
export async function DELETE(request: NextRequest, context: Context) { return companionDelete(request, (await context.params).id); }
