import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Global, Injectable, Module, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { createErrorResponse } from '@lms/types';
import { Observable } from 'rxjs';
import { resolveDependencyDeadline, type VerifiedServiceAuth } from '../http/service-auth';

const MAX_DRAIN_MS = 20_000;
const requestStarts = new WeakMap<Request, number>();
export interface DependencyRequestContext {
  deadlineAt: number;
  verifiedDeadlineAtMs?: number;
  signal: AbortSignal;
}
const requestContext = new AsyncLocalStorage<DependencyRequestContext>();
export function getDependencyRequestContext(): DependencyRequestContext | undefined { return requestContext.getStore(); }

@Injectable()
export class DrainTracker {
  private draining = false;
  private readonly active = new Set<Promise<unknown>>();

  async beginDrain(): Promise<void> {
    this.draining = true;
  }

  isDraining(): boolean {
    return this.draining;
  }

  track<T>(work: Promise<T>): Promise<T> {
    this.active.add(work);
    void work.then(() => this.active.delete(work), () => this.active.delete(work));
    return work;
  }

  async waitForDrain(timeoutMs = MAX_DRAIN_MS): Promise<boolean> {
    const duration = Number.isFinite(timeoutMs) ? Math.max(0, Math.min(timeoutMs, MAX_DRAIN_MS)) : MAX_DRAIN_MS;
    const deadline = Date.now() + duration;
    while (this.active.size > 0) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timedOut = await Promise.race([
        Promise.allSettled([...this.active]).then(() => false),
        new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(true), remaining); }),
      ]);
      if (timer) clearTimeout(timer);
      if (timedOut) return this.active.size === 0;
    }
    return true;
  }
}

@Injectable()
export class DrainInterceptor implements NestInterceptor {
  constructor(private readonly tracker: DrainTracker) {}

  intercept(execution: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = execution.switchToHttp();
    const request = http.getRequest<Request & { serviceAuth?: VerifiedServiceAuth }>();
    const response = http.getResponse<Response>();
    const controller = new AbortController();
    const abort = () => controller.abort();
    const close = () => { if (!response.writableFinished) abort(); };
    const verifiedDeadlineAtMs = request.serviceAuth?.deadlineAtMs;
    const advisory = request.headers['x-request-deadline'];
    const creatorAssistance = request.method === 'POST' && (
      /^\/api\/creator\/courses\/[^/]+\/metadata-assistance\/proposals$/u.test(request.path)
      || /^\/api\/creator\/goal-pack-versions\/[^/]+\/units\/[^/]+\/draft-assistance$/u.test(request.path));
    const careerIntelligenceAction = request.method === 'POST' && (
      request.path === '/api/roadmap-intelligence/analyze'
      || request.path === '/learning/api/roadmap-intelligence/analyze'
      || request.path === '/api/roadmap-intelligence/generate-roadmap'
      || request.path === '/learning/api/roadmap-intelligence/generate-roadmap');
    const serverBudgetMs = request.path === '/api/upload/complete' ? 400_000
      : creatorAssistance ? 120_000
      : careerIntelligenceAction ? 45_000
      : ['GET', 'HEAD'].includes(request.method) ? 5_000 : 10_000;
    const parent: DependencyRequestContext = {
      deadlineAt: resolveDependencyDeadline({
        serverDeadlineAt: (requestStarts.get(request) ?? Date.now()) + serverBudgetMs,
        verifiedDeadlineAtMs, advisoryDeadline: typeof advisory === 'string' ? advisory : undefined,
      }),
      verifiedDeadlineAtMs, signal: controller.signal,
    };
    return new Observable((subscriber) => {
      request.once('aborted', abort);
      response.once('close', close);
      if (request.aborted || response.destroyed && !response.writableFinished) abort();
      let complete!: () => void;
      this.tracker.track(new Promise<void>((resolve) => { complete = resolve; }));
      const finish = () => {
        request.removeListener('aborted', abort);
        response.removeListener('close', close);
        complete();
      };
      requestContext.run(parent, () => {
        try {
          // Keep this single source subscribed after disconnect until controller work settles.
          next.handle().subscribe({
            next: (value) => subscriber.next(value),
            error: (error: unknown) => { finish(); subscriber.error(error); },
            complete: () => { finish(); subscriber.complete(); },
          });
        } catch (error) { finish(); subscriber.error(error); }
      });
    });
  }
}

@Global()
@Module({ providers: [DrainTracker, DrainInterceptor], exports: [DrainTracker, DrainInterceptor] })
export class DrainModule {}

export function createDrainMiddleware(tracker: DrainTracker) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (request.path === '/livez') {
      next();
      return;
    }
    if (tracker.isDraining()) {
      response.status(503).json(createErrorResponse(
        'Dịch vụ đang tạm dừng để xử lý yêu cầu hiện có. Vui lòng thử lại sau.',
        503,
        randomUUID(),
      ));
      return;
    }

    requestStarts.set(request, Date.now());
    let settled = false;
    const finished = new Promise<void>((resolve) => {
      const complete = (): void => {
        if (settled) return;
        settled = true;
        response.removeListener('finish', complete);
        response.removeListener('close', complete);
        resolve();
      };
      response.once('finish', complete);
      response.once('close', complete);
    });
    tracker.track(finished);
    next();
  };
}
