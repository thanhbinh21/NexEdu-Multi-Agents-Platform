import { NextRequest } from 'next/server';
import { encodePathId, invalidOperatorTaskId, operatorSchemas, parseOperatorBody, proxyOperator, validateOperatorTaskId } from '@/lib/server/learning-operator-bff';

export async function POST(request: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  if (!validateOperatorTaskId(taskId)) return invalidOperatorTaskId();
  const parsed = await parseOperatorBody(request, operatorSchemas.proposal);
  if ('response' in parsed) return parsed.response;
  return proxyOperator(request, `/learning/api/learning-operator/tasks/${encodePathId(taskId)}/proposal`, 'POST', parsed.data);
}
