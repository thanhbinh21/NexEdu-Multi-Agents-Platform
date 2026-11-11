import http from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  callDependency,
  DependencyCallError,
  resetDependencyBreakers,
  fetchBounded,
  BoundedHttpError,
} from '../../packages/nestjs-common/src/index';

let server: http.Server | undefined;
let serverUrl = '';

function startServer(handler: http.RequestListener): Promise<string> {
  return new Promise((resolve) => {
    server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server!.address() as AddressInfo;
      serverUrl = `http://127.0.0.1:${addr.port}`;
      resolve(serverUrl);
    });
  });
}

function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
    server = undefined;
  });
}

beforeEach(() => {
  resetDependencyBreakers();
});

afterEach(async () => {
  await stopServer();
  resetDependencyBreakers();
});

describe('Gate F1 — Real Owner Transport Assertions', () => {
  it('handles real HTTP slow-headers by timing out before headers arrive', async () => {
    await startServer((_req, res) => {
      setTimeout(() => {
        try {
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          res.end('delayed');
        } catch {}
      }, 500);
    });

    const now = Date.now();
    const deadlineAt = now + 100;

    await expect(
      fetchBounded(`${serverUrl}/slow-headers`, {}, {
        deadlineAt,
        maxResponseBytes: 1024,
        dependency: 'test-owner',
        capability: 'slow-headers',
      })
    ).rejects.toMatchObject({
      code: 'DEADLINE_EXCEEDED',
      responseStarted: false,
    });
  });

  it('handles real HTTP slow-body by enforcing body read deadline and cancelling stream without retry', async () => {
    await startServer((_req, res) => {
      res.writeHead(200, {
        'Content-Type': 'text/plain',
        'Transfer-Encoding': 'chunked',
      });
      res.write('initial-chunk\n');
      setTimeout(() => {
        try {
          res.write('delayed-chunk\n');
          res.end();
        } catch {}
      }, 800);
    });

    const now = Date.now();
    const deadlineAt = now + 200;

    const error = await fetchBounded(`${serverUrl}/slow-body`, {}, {
      deadlineAt,
      maxResponseBytes: 1024,
      dependency: 'test-owner',
      capability: 'slow-body',
    }).catch((e) => e);

    expect(error).toBeInstanceOf(BoundedHttpError);
    expect(error.code).toBe('DEADLINE_EXCEEDED');
    expect(error.responseStarted).toBe(true);
    expect(error.effect).toBe('UNKNOWN');
  });

  it('propagates caller disconnect/abort to active socket and stream reader', async () => {
    let serverDetectedClose = false;
    await startServer((req, res) => {
      req.on('close', () => {
        serverDetectedClose = true;
      });
      res.writeHead(200, {
        'Content-Type': 'text/plain',
        'Transfer-Encoding': 'chunked',
      });
      res.write('streaming-start\n');
    });

    const controller = new AbortController();
    const promise = fetchBounded(`${serverUrl}/stream-abort`, {
      signal: controller.signal,
    }, {
      deadlineAt: Date.now() + 5000,
      maxResponseBytes: 4096,
      dependency: 'test-owner',
      capability: 'abort-stream',
    });

    await new Promise((r) => setTimeout(r, 50));
    controller.abort();

    await expect(promise).rejects.toMatchObject({
      code: 'REQUEST_ABORTED',
    });

    await new Promise((r) => setTimeout(r, 100));
    expect(serverDetectedClose).toBe(true);
  });

  it('rejects mid-backoff when deadline expires without dispatching a second HTTP request', async () => {
    let requestsReceived = 0;
    await startServer((_req, res) => {
      requestsReceived++;
      res.writeHead(503, {
        'Content-Type': 'application/json',
      });
      res.end(JSON.stringify({ error: 'temporarily_unavailable' }));
    });

    let mockClock = 1_000_000;
    const nowFn = () => mockClock;
    const deadlineAt = mockClock + 100;

    const promise = callDependency({
      dependency: 'test-owner-backoff',
      capability: 'status-check',
      operation: 'READ',
      deadlineAt,
      now: nowFn,
      random: () => 0.1, // delay = 20ms < remainingMs (100ms)
      execute: async () => {
        const response = await fetch(`${serverUrl}/transient-503`);
        setTimeout(() => {
          mockClock += 500; // advance past deadline during backoff sleep
        }, 5);
        return response;
      },
    });

    await expect(promise).rejects.toMatchObject({
      code: 'DEADLINE_EXCEEDED',
      effect: 'UNKNOWN',
    });

    expect(requestsReceived).toBe(1);
  });

  it('restricts 20 concurrent half-open calls to dispatch exactly one real probe across sockets', async () => {
    let serverHits = 0;
    await startServer((_req, res) => {
      serverHits++;
      res.writeHead(serverHits <= 5 ? 503 : 200, { 'Content-Type': 'text/plain' });
      res.end(serverHits <= 5 ? 'error' : 'probe-recovered');
    });

    let mockClock = 1_000_000;
    const nowFn = () => mockClock;

    for (let i = 0; i < 5; i++) {
      const res = await callDependency({
        dependency: 'test-half-open-owner',
        capability: 'probe-endpoint',
        operation: 'UNSAFE_WRITE',
        deadlineAt: mockClock + 5000,
        now: nowFn,
        execute: async () => fetch(`${serverUrl}/breaker-test`),
      });
      expect(res.status).toBe(503);
    }
    expect(serverHits).toBe(5);

    await expect(
      callDependency({
        dependency: 'test-half-open-owner',
        capability: 'probe-endpoint',
        operation: 'UNSAFE_WRITE',
        deadlineAt: mockClock + 5000,
        now: nowFn,
        execute: async () => fetch(`${serverUrl}/breaker-test`),
      })
    ).rejects.toMatchObject({
      code: 'CIRCUIT_OPEN',
      effect: 'NOT_SENT',
    });
    expect(serverHits).toBe(5);

    mockClock += 20_000;

    let probeStarted = false;
    let releaseProbeResponse!: (res: Response) => void;
    const probeResponsePromise = new Promise<Response>((resolve) => {
      releaseProbeResponse = resolve;
    });

    const calls = Array.from({ length: 20 }, (_, idx) => {
      return callDependency({
        dependency: 'test-half-open-owner',
        capability: 'probe-endpoint',
        operation: 'READ',
        deadlineAt: mockClock + 10_000,
        now: nowFn,
        execute: async () => {
          if (!probeStarted) {
            probeStarted = true;
            const realRes = await fetch(`${serverUrl}/breaker-test`);
            releaseProbeResponse(realRes);
            return probeResponsePromise;
          }
          return fetch(`${serverUrl}/breaker-test`);
        },
      });
    });

    const results = await Promise.allSettled(calls);

    const rejections = results.filter((r) => r.status === 'rejected');
    const successes = results.filter((r) => r.status === 'fulfilled');

    expect(serverHits).toBe(6);
    expect(successes.length).toBe(1);
    expect(rejections.length).toBe(19);

    for (const rej of rejections) {
      if (rej.status === 'rejected') {
        expect(rej.reason).toMatchObject({
          code: 'CIRCUIT_OPEN',
          effect: 'NOT_SENT',
        });
      }
    }
  });

  it('does not repeat non-idempotent write when socket connection drops (lost-write-ACK)', async () => {
    let writesReceived = 0;
    await startServer((req) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        writesReceived++;
        req.socket.destroy();
      });
    });

    await expect(
      callDependency({
        dependency: 'test-write-owner',
        capability: 'mutate-data',
        operation: 'UNSAFE_WRITE',
        deadlineAt: Date.now() + 3000,
        execute: async (_remainingMs, signal) => {
          try {
            return await fetch(`${serverUrl}/unsafe-write`, {
              method: 'POST',
              body: JSON.stringify({ action: 'create-record' }),
              headers: { 'Content-Type': 'application/json' },
              signal,
            });
          } catch (err: any) {
            throw new DependencyCallError('TRANSPORT_ERROR', {
              effect: 'UNKNOWN',
              responseStarted: false,
            });
          }
        },
      })
    ).rejects.toMatchObject({
      code: 'TRANSPORT_ERROR',
      effect: 'UNKNOWN',
    });

    expect(writesReceived).toBe(1);
  });
});
