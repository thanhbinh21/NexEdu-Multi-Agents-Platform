import { NextRequest, NextResponse } from 'next/server';
import { callApi } from '@/lib/server/api-client';
import type { RoadmapProgressView } from '@lms/types';

export async function GET(request: NextRequest, { params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  const result = await callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(roadmapId)}`, undefined, true, undefined, expectedUserId);
  return NextResponse.json(result, { status: result.code, headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  const result = await callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(roadmapId)}`, {
    method: 'PUT',
    body: await request.text(),
  }, true, undefined, expectedUserId);
  return NextResponse.json(result, { status: result.code, headers: { 'Cache-Control': 'no-store' } });
}
