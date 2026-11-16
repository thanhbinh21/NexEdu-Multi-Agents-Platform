import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createApp, createDrainMiddleware, drainMiddleware, helmet, helmetMiddleware } = vi.hoisted(() => ({
  createApp: vi.fn(),
  createDrainMiddleware: vi.fn(),
  drainMiddleware: vi.fn(),
  helmet: vi.fn(),
  helmetMiddleware: vi.fn(),
}));

vi.mock('@nestjs/core', () => ({ NestFactory: { create: createApp } }));
vi.mock('helmet', () => ({ default: helmet }));
vi.mock('../../src/app.module.js', () => ({ AppModule: class AppModule {} }));
vi.mock('@lms/nestjs-common', () => ({
  createDrainMiddleware,
  DrainInterceptor: class DrainInterceptor {},
  DrainTracker: class DrainTracker {},
}));

import helmetFactory from 'helmet';
import { DrainInterceptor, DrainTracker, createDrainMiddleware as makeDrainMiddleware } from '@lms/nestjs-common';

function makeRuntimeApp({ listen = vi.fn(async () => undefined), serverClose = vi.fn((callback: (error?: Error) => void) => callback()),
  beginDrain = vi.fn(async () => undefined), waitForDrain = vi.fn(async () => true) } = {}) {
  const drain = { beginDrain, waitForDrain };
  const interceptor = {};
  const server = { close: serverClose };
  const app = {
    get: vi.fn((token: unknown) => token === DrainTracker ? drain : token === DrainInterceptor ? interceptor : undefined),
    use: vi.fn(),
    useGlobalInterceptors: vi.fn(),
    useBodyParser: vi.fn(),
    listen,
    getHttpServer: vi.fn(() => server),
    close: vi.fn(async () => undefined),
  };
  createApp.mockResolvedValue(app);
  return { app, drain, interceptor, server, listen, serverClose, beginDrain, waitForDrain };
}

describe('AI HTTP runtime lifecycle', () => {
  beforeEach(() => {
    createApp.mockReset();
    createDrainMiddleware.mockReset().mockReturnValue(drainMiddleware);
    helmet.mockReset().mockReturnValue(helmetMiddleware);
  });

  it('closes before listen without closing a nonexistent listener, and always closes Nest', async () => {
    const { app, serverClose } = makeRuntimeApp();
    const { createAiHttpRuntime } = await import('../../src/http-runtime.js');
    const runtime = await createAiHttpRuntime({ port: 4100 } as never, false);

    await expect(runtime.close()).resolves.toBeUndefined();
    expect(serverClose).not.toHaveBeenCalled();
    expect(app.close).toHaveBeenCalledOnce();
  });

  it('closes Nest when the initial listener fails', async () => {
    const listen = vi.fn(async () => { throw new Error('listen failed'); });
    const { app, serverClose } = makeRuntimeApp({ listen });
    const { createAiHttpRuntime } = await import('../../src/http-runtime.js');

    await expect(createAiHttpRuntime({ port: 4100 } as never)).rejects.toThrow('AI_HTTP_LISTEN_FAILED');
    expect(listen).toHaveBeenCalledWith(4100, '0.0.0.0');
    expect(serverClose).not.toHaveBeenCalled();
    expect(app.close).toHaveBeenCalledOnce();
  });

  it('closes Nest even when draining or closing the listener fails', async () => {
    const drainFailure = makeRuntimeApp({ beginDrain: vi.fn(async () => { throw new Error('drain failed'); }) });
    const { createAiHttpRuntime } = await import('../../src/http-runtime.js');
    const drainRuntime = await createAiHttpRuntime({ port: 4100 } as never);
    await expect(drainRuntime.close()).rejects.toThrow('AI_HTTP_DRAIN_FAILED');
    expect(drainFailure.app.close).toHaveBeenCalledOnce();
    expect(drainFailure.serverClose).not.toHaveBeenCalled();

    const listenerFailure = makeRuntimeApp({ serverClose: vi.fn((callback: (error?: Error) => void) => callback(new Error('close failed'))) });
    const listenerRuntime = await createAiHttpRuntime({ port: 4100 } as never);
    await expect(listenerRuntime.close()).rejects.toThrow('AI_HTTP_DRAIN_FAILED');
    expect(listenerFailure.serverClose).toHaveBeenCalledOnce();
    expect(listenerFailure.app.close).toHaveBeenCalledOnce();
  });

  it('installs production middleware, listens, and drains before closing', async () => {
    const { app, drain, interceptor, listen, serverClose } = makeRuntimeApp();
    const { createAiHttpRuntime } = await import('../../src/http-runtime.js');
    const runtime = await createAiHttpRuntime({ port: 4100 } as never);

    expect(makeDrainMiddleware).toHaveBeenCalledWith(drain);
    expect(app.use).toHaveBeenCalledWith(drainMiddleware);
    expect(app.useGlobalInterceptors).toHaveBeenCalledWith(interceptor);
    expect(app.useBodyParser).toHaveBeenCalledWith('json', { limit: '36mb' });
    expect(helmetFactory).toHaveBeenCalledOnce();
    expect(app.use).toHaveBeenCalledWith(helmetMiddleware);
    expect(listen).toHaveBeenCalledWith(4100, '0.0.0.0');

    await runtime.close();
    expect(drain.beginDrain).toHaveBeenCalledOnce();
    expect(drain.waitForDrain).toHaveBeenCalledWith(18_000);
    expect(serverClose).toHaveBeenCalledOnce();
    expect(app.close).toHaveBeenCalledOnce();
  });
});
