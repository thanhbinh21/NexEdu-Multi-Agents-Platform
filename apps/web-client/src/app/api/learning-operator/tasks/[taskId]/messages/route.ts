import { NextRequest } from 'next/server';
import { operatorSchemas, parseOperatorBody, proxyOperator, validateOperatorTaskId, invalidOperatorTaskId } from '@/lib/server/learning-operator-bff';

export async function POST(request: NextRequest, context: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await context.params;
  if (!validateOperatorTaskId(taskId)) return invalidOperatorTaskId();
  const parsed = await parseOperatorBody(request, operatorSchemas.message);
  if ('response' in parsed) return parsed.response;
  return proxyOperator(request, `/learning/api/learning-operator/tasks/${encodeURIComponent(taskId)}/messages`, 'POST', parsed.data);
}
