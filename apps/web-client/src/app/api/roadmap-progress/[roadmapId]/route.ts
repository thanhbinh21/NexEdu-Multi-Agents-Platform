import { NextRequest, NextResponse } from 'next/server';
import { callApi } from '@/lib/api-client';
import type { RoadmapProgressView } from '@lms/types';

export async function GET(request: NextRequest, { params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const result = await callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(roadmapId)}`, undefined, true);
  return NextResponse.json(result, { status: result.code, headers: { 'Cache-Control': 'no-store' } });
}
