import { getCacheClient } from '@lms/cache';

type ReadinessClient = { eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown> };
const TTL_MS = 15_000;
const clock = `local clock = redis.call('TIME')
local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
`;
const heartbeatScript = `${clock}
redis.call('ZADD', KEYS[1], now + ARGV[2], ARGV[1])
redis.call('PEXPIRE', KEYS[1], ARGV[2])
return 1`;
const checkScript = `${clock}return redis.call('ZCARD', KEYS[1]) > 0 and 1 or 0`;
const removeScript = `redis.call('ZREM', KEYS[1], ARGV[1]); return 1`;

export class BackgroundWorkerReadiness {
  constructor(private readonly getClient: () => ReadinessClient | null = () => getCacheClient() as ReadinessClient | null) {}

  heartbeat(workerId: string, generation: number): Promise<boolean> {
    return this.run(heartbeatScript, generation, [workerId, String(TTL_MS)]);
  }

  hasHealthyWorker(generation: number): Promise<boolean> {
    return this.run(checkScript, generation, []);
  }

  remove(workerId: string, generation: number): Promise<boolean> {
    return this.run(removeScript, generation, [workerId]);
  }

  private async run(script: string, generation: number, args: string[]): Promise<boolean> {
    if (!Number.isSafeInteger(generation) || generation < 1) return false;
    try {
      const client = this.getClient();
      if (!client) return false;
      return await client.eval(script, {
        keys: [`nexedu:ai:background-worker-readiness:v1:{global}:generation:${generation}`],
        arguments: args,
      }) === 1;
    } catch { return false; }
  }
}
