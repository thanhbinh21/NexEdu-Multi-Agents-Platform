import { NextRequest, NextResponse } from 'next/server';
import type { CareerCapabilities } from '@lms/types';
import { proxyPersonalApi } from '@/lib/server/personal-roadmap-bff';

export async function GET(request: NextRequest) {
  const operation = request.nextUrl.searchParams.get('operation');
  if ([...request.nextUrl.searchParams.keys()].some(key => key !== 'operation') || request.nextUrl.searchParams.getAll('operation').length > 1
    || operation && operation !== 'ANALYSIS' && operation !== 'ROADMAP_GENERATION') {
    return NextResponse.json({ success: false, code: 400, message: 'Yêu cầu chưa hợp lệ.', data: null, trace_id: '' }, { status: 400 });
  }
  return proxyPersonalApi<CareerCapabilities>(request, `/learning/api/roadmap-intelligence/capabilities${operation ? `?operation=${operation}` : ''}`, 'GET');
}
