import { callDependency, childDeadlineAt, fetchBounded, getDependencyRequestContext, normalizeDependencyName, resolveDependencyDeadline } from '@lms/nestjs-common';

export async function fetchWithTimeout(input: string | URL, init: RequestInit = {}, timeoutMs = 10_000): Promise<Response> {
  const parent = getDependencyRequestContext();
  const operation = ['GET', 'HEAD'].includes((init.method || 'GET').toUpperCase()) ? 'READ' : 'UNSAFE_WRITE';
  const localDeadlineAt = Date.now() + Math.min(timeoutMs, operation === 'READ' ? 5_000 : 10_000);
  const deadlineAt = resolveDependencyDeadline({
    serverDeadlineAt: parent ? childDeadlineAt(parent.deadlineAt, localDeadlineAt) : localDeadlineAt,
    advisoryDeadline: new Headers(init.headers).get('x-request-deadline') ?? undefined,
  });
  const signal = parent && init.signal ? AbortSignal.any([parent.signal, init.signal]) : parent?.signal ?? init.signal ?? undefined;
  const dependency = normalizeDependencyName(input);
  const capability = operation === 'READ' ? 'owner-read' : 'owner-write';
  return callDependency({
    dependency, capability, operation, deadlineAt, signal,
    execute: (_remainingMs, signal) => fetchBounded(input, { ...init, signal }, {
      deadlineAt, maxResponseBytes: 8 * 1024 * 1024, dependency, capability,
    }),
  });
}

export function fetchCourseWithCircuitBreaker(input: string | URL, init: RequestInit = {}, timeoutMs = Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || 2_000)): Promise<Response> {
  return fetchWithTimeout(input, init, timeoutMs);
}
