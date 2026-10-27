import { NextRequest } from 'next/server';
import { encodePathId, invalidOperatorTaskId, proxyOperator, validateOperatorTaskId } from '@/lib/server/learning-operator-bff';

export async function GET(request: NextRequest, { params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  if (!validateOperatorTaskId(taskId)) return invalidOperatorTaskId();
  return proxyOperator(request, `/learning/api/learning-operator/tasks/${encodePathId(taskId)}`, 'GET');
}
