import { describe, expect, it } from 'vitest';
import { OperatorRunnerService } from '../src/learning-operator/operator-runner.service.js';
import { CompanionService } from '../src/learning-companion/companion.service.js';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

describe('AI background worker shutdown', () => {
  it('stops Operator claims before the active tick is awaited', async () => {
    const work = deferred();
    const started = deferred();
    let claims = 0;
    const tasks = { policy: { maxSlots: 1 }, claim: async () => { claims += 1; return { taskId: 'task-1' }; } };
    const runner = new OperatorRunnerService(tasks as never, {} as never, {} as never, {} as never, {} as never, async () => {});
    (runner as any).run = async () => { started.resolve(); await work.promise; };

    const ticking = runner.tick();
    await started.promise;
    runner.beginDrain();
    await runner.tick();
    expect(claims).toBe(1);
    work.resolve();
    await ticking;
  });

  it('waits for an active Operator tick before module destruction completes', async () => {
    const work = deferred();
    const started = deferred();
    const tasks = { policy: { maxSlots: 1 }, claim: async () => ({ taskId: 'task-1' }) };
    const runner = new OperatorRunnerService(tasks as never, {} as never, {} as never, {} as never, {} as never, async () => {});
    (runner as any).run = async () => { started.resolve(); await work.promise; };

    const ticking = runner.tick();
    await started.promise;
    let destroyed = false;
    const closing = Promise.resolve(runner.onModuleDestroy()).then(() => { destroyed = true; });
    await Promise.resolve();
    expect(destroyed).toBe(false);
    work.resolve();
    await Promise.all([ticking, closing]);
    expect(destroyed).toBe(true);
  });

  it('stops Companion claims before the active tick is awaited', async () => {
    const work = deferred();
    const started = deferred();
    let claims = 0;
    const companion = new CompanionService({} as never, { enabled: true, mode: 'GEMINI', maxSlots: 1 } as never,
      {} as never, {} as never);
    (companion as any).claim = async () => { claims += 1; return { turnId: 'turn-1' }; };
    (companion as any).run = async () => { started.resolve(); await work.promise; };

    const ticking = companion.tick();
    await started.promise;
    companion.beginDrain();
    await companion.tick();
    expect(claims).toBe(1);
    work.resolve();
    await ticking;
  });

  it('waits for an active Companion tick before module destruction completes', async () => {
    const work = deferred();
    const started = deferred();
    const companion = new CompanionService({} as never, { enabled: true, mode: 'GEMINI', maxSlots: 1 } as never,
      {} as never, {} as never);
    (companion as any).claim = async () => ({ turnId: 'turn-1' });
    (companion as any).run = async () => { started.resolve(); await work.promise; };

    const ticking = companion.tick();
    await started.promise;
    let destroyed = false;
    const closing = Promise.resolve(companion.onModuleDestroy()).then(() => { destroyed = true; });
    await Promise.resolve();
    expect(destroyed).toBe(false);
    work.resolve();
    await Promise.all([ticking, closing]);
    expect(destroyed).toBe(true);
  });
});
