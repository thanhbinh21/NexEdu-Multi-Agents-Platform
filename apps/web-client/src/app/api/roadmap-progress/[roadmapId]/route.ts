import { NextRequest, NextResponse } from 'next/server';
import { callApi } from '@/lib/api-client';
import type { RoadmapProgressView } from '@lms/types';

export async function GET(request: NextRequest, { params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const raw = request.nextUrl.searchParams.get('catalogRevision');
  const revision = Number(raw);
  if (!raw || !Number.isSafeInteger(revision) || revision < 1) {
    return NextResponse.json({ success: false, code: 400, message: 'Phiên bản lộ trình không hợp lệ.', data: null, trace_id: '' }, { status: 400 });
  }
  const result = await callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(roadmapId)}?catalogRevision=${revision}`, undefined, true);
  return NextResponse.json(result, { status: result.code, headers: { 'Cache-Control': 'no-store' } });
}
