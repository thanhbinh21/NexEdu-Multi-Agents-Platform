import { callDependency, childDeadlineAt, fetchBounded, getDependencyRequestContext, normalizeDependencyName, resolveDependencyDeadline, type DependencyOperation } from '@lms/nestjs-common';

export async function fetchWithTimeout(input: string | URL, init: RequestInit = {}, timeoutMs = 10_000, operation?: DependencyOperation): Promise<Response> {
  const parent = getDependencyRequestContext();
  const resolvedOp: DependencyOperation = operation ?? (['GET', 'HEAD'].includes((init.method || 'GET').toUpperCase()) ? 'READ' : 'UNSAFE_WRITE');
  const localDeadlineAt = Date.now() + Math.min(timeoutMs, resolvedOp === 'READ' ? 5_000 : 10_000);
  const deadlineAt = resolveDependencyDeadline({
    serverDeadlineAt: parent ? childDeadlineAt(parent.deadlineAt, localDeadlineAt) : localDeadlineAt,
    advisoryDeadline: new Headers(init.headers).get('x-request-deadline') ?? undefined,
  });
  const signal = parent && init.signal ? AbortSignal.any([parent.signal, init.signal]) : parent?.signal ?? init.signal ?? undefined;
  const dependency = normalizeDependencyName(input);
  return callDependency({
    dependency, capability: 'internal-json', operation: resolvedOp, deadlineAt, signal,
    execute: (_remainingMs, signal) => fetchBounded(input, { ...init, signal }, {
      deadlineAt, maxResponseBytes: 8 * 1024 * 1024, dependency, capability: 'internal-json',
    }),
  });
}
