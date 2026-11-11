import { callDependency, childDeadlineAt, fetchBounded, getDependencyRequestContext, resolveDependencyDeadline, type DependencyOperation } from '@lms/nestjs-common';

export async function fetchWithTimeout(input: string | URL, init: RequestInit = {}, timeoutMs = 10_000, operation: DependencyOperation = 'UNSAFE_WRITE'): Promise<Response> {
  const parent = getDependencyRequestContext();
  const localDeadlineAt = Date.now() + Math.min(timeoutMs, operation === 'READ' ? 5_000 : 10_000);
  const deadlineAt = resolveDependencyDeadline({
    serverDeadlineAt: parent ? childDeadlineAt(parent.deadlineAt, localDeadlineAt) : localDeadlineAt,
    advisoryDeadline: new Headers(init.headers).get('x-request-deadline') ?? undefined,
  });
  const signal = parent && init.signal ? AbortSignal.any([parent.signal, init.signal]) : parent?.signal ?? init.signal ?? undefined;
  return callDependency({
    dependency: 'auth', capability: 'user-read', operation, deadlineAt, signal,
    execute: (_remainingMs, signal) => fetchBounded(input, { ...init, signal }, {
      deadlineAt, maxResponseBytes: 8 * 1024 * 1024, maxRequestBytes: 64 * 1024, dependency: 'auth', capability: 'user-read',
    }),
  });
}
