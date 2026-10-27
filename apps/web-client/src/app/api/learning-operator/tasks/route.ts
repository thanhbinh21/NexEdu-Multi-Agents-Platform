import { NextRequest } from 'next/server';
import { invalidOperatorRequestId, operatorSchemas, parseOperatorBody, proxyOperator, validateOperatorTaskId, type StartOperatorTaskInput } from '@/lib/server/learning-operator-bff';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const requestIds = params.getAll('requestId');
  if (params.size !== 1 || requestIds.length !== 1 || !validateOperatorTaskId(requestIds[0]!)) return invalidOperatorRequestId();
  return proxyOperator(request, `/learning/api/learning-operator/tasks?requestId=${encodeURIComponent(requestIds[0]!)}`, 'GET');
}

export async function POST(request: NextRequest) {
  const parsed = await parseOperatorBody<StartOperatorTaskInput>(request, operatorSchemas.start);
  if ('response' in parsed) return parsed.response;
  return proxyOperator(request, '/learning/api/learning-operator/tasks', 'POST', parsed.data);
}
