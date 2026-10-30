import { createHash } from 'node:crypto';
import { authUserIdSchema } from '@lms/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function deriveAgentTaskId(actorId: string, requestId: string): string {
  if (!authUserIdSchema.safeParse(actorId).success || !UUID.test(requestId)) throw new TypeError('INVALID_AGENT_TASK_ID_INPUT');
  const normalizedActorId = UUID.test(actorId) ? actorId.toLowerCase() : actorId;
  const bytes = createHash('sha256').update(`nexedu.agent-task.v1\0${normalizedActorId}\0${requestId.toLowerCase()}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
