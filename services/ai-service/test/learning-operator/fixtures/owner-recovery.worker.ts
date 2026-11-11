import { RemoteOwnerClient } from '../../../src/integrations/learning/remote-owner.client.js';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { OperatorTaskService, type OperatorLease, type TaskActor } from '../../../src/learning-operator/operator-task.service.js';
import { RemoteOperatorWriteBoundary } from '../../../src/learning-operator/remote-operator-write.boundary.js';
import { loadAiPolicy } from '../../../src/agent-core/policies/ai-policy.js';

type Input = {
  mode: 'KILL_BEFORE_ACTIVATE' | 'KILL_AFTER_OWNER_ACK' | 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK';
  taskId?: string;
  operationId?: string;
  actor?: TaskActor;
  lease?: OperatorLease;
};

function send(stage: string, input: Input): void {
  process.send?.({ stage, taskId: input.taskId, operationId: input.operationId });
}

function waitForParent(): Promise<void> {
  return new Promise(resolve => process.once('message', message => {
    if (typeof message === 'object' && message !== null && (message as { continue?: unknown }).continue === true) resolve();
  }));
}

async function main(): Promise<void> {
  const input = JSON.parse(process.argv[2] ?? '') as Input;
  if (!process.env.DATABASE_URL_AI || !input.mode) throw new Error('WORKER_INPUT_INVALID');

  const prisma = new PrismaService();
  await prisma.$connect();
  try {
    const owner = new RemoteOwnerClient();
    const boundary = new RemoteOperatorWriteBoundary(prisma, owner);
    const policy = loadAiPolicy(process.env, true).operator;
    const tasks = new OperatorTaskService(prisma, policy);

    if (!input.actor || !input.taskId || !input.operationId || !input.lease
      || input.actor.userId !== input.lease.ownerId || input.taskId !== input.lease.taskId) {
      throw new Error('WORKER_INPUT_INVALID');
    }

    if (input.mode === 'KILL_BEFORE_ACTIVATE') {
      const activate = owner.activateWriter.bind(owner);
      owner.activateWriter = async (...args) => {
        send('OUTBOX_DURABLE_BEFORE_ACTIVATE', input);
        await waitForParent();
        return activate(...args);
      };
    } else if (input.mode === 'KILL_AFTER_OWNER_ACK' || input.mode === 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK') {
      const execute = owner.execute.bind(owner);
      let failPersistence = false;
      if (input.mode === 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK') {
        const persistence = prisma as unknown as { $transaction: (...args: unknown[]) => Promise<unknown> };
        const transaction = persistence.$transaction.bind(prisma);
        persistence.$transaction = (...args) => {
          if (failPersistence) {
            failPersistence = false;
            return Promise.reject(new Error('INJECTED_POST_ACK_PERSISTENCE_FAILURE'));
          }
          return transaction(...args);
        };
      }
      owner.execute = async (...args) => {
        const ack = await execute(...args);
        send('OWNER_ACK_BEFORE_AI_PERSISTENCE', input);
        await waitForParent();
        if (input.mode === 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK') failPersistence = true;
        return ack;
      };
    } else throw new Error('WORKER_MODE_INVALID');

    await boundary.execute(input.actor, input.taskId, input.operationId, input.lease);
    send('EXECUTE_RETURNED', input);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch(() => {
  process.stdout.write('OWNER_RECOVERY_WORKER_FAILED\n');
  process.exitCode = 1;
});
