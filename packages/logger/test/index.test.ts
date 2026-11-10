import { PassThrough } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLoggerOptions } from '../src/index.js';

describe('shared logger output policy', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('redacts credentials and raw errors while retaining only UUID correlation IDs', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const output = new PassThrough();
    const chunks: string[] = [];
    output.setEncoding('utf8');
    output.on('data', (chunk: string) => chunks.push(chunk));
    const testLogger = pino(createLoggerOptions('production'), output);
    const validTraceId = '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c';

    testLogger.error({
      errorCode: 'REQUEST_FAILED',
      traceId: 'private-token.signature',
      trace_id: 'provider-secret',
      token: 'private-token',
      err: new Error('SQL password=private-db-secret'),
      nested: { password: 'private-password' },
    }, 'Request failed');
    testLogger.error({ errorCode: 'REQUEST_FAILED', traceId: validTraceId }, 'Request failed');
    testLogger.flush();
    await new Promise((resolve) => setImmediate(resolve));

    const lines = chunks.map((chunk) => JSON.parse(chunk) as Record<string, unknown>);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ errorCode: 'REQUEST_FAILED', msg: 'Request failed' });
    expect(lines[0]).not.toHaveProperty('traceId');
    expect(lines[0]).not.toHaveProperty('trace_id');
    expect(JSON.stringify(lines[0])).not.toMatch(/private-token|provider-secret|private-password|SQL|private-db-secret/);
    expect(lines[1]).toMatchObject({ errorCode: 'REQUEST_FAILED', traceId: validTraceId });

    output.end();
    testLogger.flush();
  });
});
