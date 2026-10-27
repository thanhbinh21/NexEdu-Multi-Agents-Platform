import { NextRequest } from 'next/server';
import { invalidOperatorTaskId, operatorSchemas, parseOperatorBody, proxyOperator, validateOperatorTaskId } from '@/lib/server/learning-operator-bff';

export async function POST(request: NextRequest, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  if (!validateOperatorTaskId(taskId)) return invalidOperatorTaskId();
  const parsed = await parseOperatorBody(request, operatorSchemas.recover);
  if ('response' in parsed) return parsed.response;
  return proxyOperator(request, `/learning/api/learning-operator/tasks/${encodeURIComponent(taskId)}/recover`, 'POST', parsed.data);
}
