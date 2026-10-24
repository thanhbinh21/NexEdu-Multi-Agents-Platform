import { NextResponse } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import type { RoadmapProgressHistory } from '@lms/types';

export async function GET(request: Request) {
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  const result = await callApi<RoadmapProgressHistory>('/learning/api/roadmap-progress', undefined, true, undefined, expectedUserId);
  return NextResponse.json(result, { status: result.code, headers: { 'Cache-Control': 'no-store' } });
}
