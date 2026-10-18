import { NextRequest } from 'next/server';
import type { CareerCapabilities } from '@lms/types';
import { proxyPersonalApi } from '@/lib/personal-roadmap-bff';

export async function GET(request: NextRequest) {
  return proxyPersonalApi<CareerCapabilities>(request, '/learning/api/roadmap-intelligence/capabilities', 'GET');
}
