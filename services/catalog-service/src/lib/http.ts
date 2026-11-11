import { callDependency, childDeadlineAt, fetchBounded, getDependencyRequestContext, resolveDependencyDeadline, type DependencyOperation } from '@lms/nestjs-common';

export async function fetchWithTimeout(input: string | URL, init: RequestInit = {}, timeoutMs = 10_000,
  options: { dependency: string; capability: string; operation?: DependencyOperation; maxRequestBytes?: number; maxResponseBytes?: number; parentDeadlineAt?: number } = { dependency: 'unknown', capability: 'unknown' }): Promise<Response> {
  const operation = options.operation ?? 'UNSAFE_WRITE';
  const parent = getDependencyRequestContext();
  const localDeadlineAt = Date.now() + timeoutMs;
  const parentDeadlineAt = Math.min(parent?.deadlineAt ?? Infinity, options.parentDeadlineAt ?? Infinity);
  const deadlineAt = resolveDependencyDeadline({
    serverDeadlineAt: Number.isFinite(parentDeadlineAt) ? childDeadlineAt(parentDeadlineAt, localDeadlineAt) : localDeadlineAt,
    advisoryDeadline: new Headers(init.headers).get('x-request-deadline') ?? undefined,
  });
  const signal = parent && init.signal ? AbortSignal.any([parent.signal, init.signal]) : parent?.signal ?? init.signal ?? undefined;
  return callDependency({
    dependency: options.dependency, capability: options.capability, operation, deadlineAt, signal,
    execute: (_remainingMs, attemptSignal) => fetchBounded(input, { ...init, signal: attemptSignal }, {
      deadlineAt, maxResponseBytes: options.maxResponseBytes ?? 8 * 1024 * 1024, maxRequestBytes: options.maxRequestBytes ?? 512 * 1024,
      dependency: options.dependency, capability: options.capability,
    }),
  });
}
