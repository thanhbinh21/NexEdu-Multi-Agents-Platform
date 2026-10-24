import { NextRequest } from 'next/server';
import { proxyOperator } from '@/lib/server/learning-operator-bff';

export async function GET(request: NextRequest) {
  return proxyOperator(request, '/learning/api/learning-operator/capabilities', 'GET');
}
