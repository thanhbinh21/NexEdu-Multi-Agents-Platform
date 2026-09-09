export type RetryLabFailureMode = 'TRANSIENT' | 'TIMEOUT' | 'DUPLICATE_REQUEST';

export interface RetryLabInput {
  attempts: number;
  failureMode: RetryLabFailureMode;
  idempotencyEnabled: boolean;
}

export interface RetryLabStep {
  attempt: number;
  result: 'FAILED' | 'SUCCEEDED' | 'DEDUPLICATED';
  retryable: boolean;
  sideEffectApplied: boolean;
  explanation: string;
}

export interface RetryLabResult {
  steps: RetryLabStep[];
  totalSideEffects: number;
  lesson: string;
}

/**
 * A small deterministic teaching model. It is intentionally separate from
 * production retry policy and never creates learner evidence or requests.
 */
export function simulateRetryLab(input: RetryLabInput): RetryLabResult {
  const attempts = Math.min(5, Math.max(1, Math.trunc(input.attempts)));
  const steps: RetryLabStep[] = [];
  let sideEffects = 0;
  let succeeded = false;

  for (let index = 0; index < attempts; index += 1) {
    const attempt = index + 1;
    if (input.failureMode === 'DUPLICATE_REQUEST' && succeeded) {
      const deduplicated = input.idempotencyEnabled;
      steps.push({
        attempt,
        result: deduplicated ? 'DEDUPLICATED' : 'SUCCEEDED',
        retryable: false,
        sideEffectApplied: !deduplicated,
        explanation: deduplicated
          ? 'Request trùng được nhận diện bằng idempotency key; side effect không chạy lại.'
          : 'Request trùng không có idempotency boundary; side effect chạy thêm lần nữa.',
      });
      if (!deduplicated) sideEffects += 1;
      continue;
    }

    const shouldFail = input.failureMode !== 'DUPLICATE_REQUEST' && attempt < attempts;
    if (shouldFail) {
      steps.push({
        attempt,
        result: 'FAILED',
        retryable: true,
        sideEffectApplied: false,
        explanation: input.failureMode === 'TIMEOUT'
          ? 'Client chưa biết server đã xử lý tới đâu; cần idempotency trước khi retry.'
          : 'Lỗi tạm thời có thể retry khi operation không tạo side effect nguy hiểm.',
      });
      continue;
    }

    succeeded = true;
    sideEffects += 1;
    steps.push({
      attempt,
      result: 'SUCCEEDED',
      retryable: false,
      sideEffectApplied: true,
      explanation: 'Request thành công và áp dụng side effect một lần.',
    });
  }

  return {
    steps,
    totalSideEffects: sideEffects,
    lesson: input.failureMode === 'DUPLICATE_REQUEST'
      ? input.idempotencyEnabled
        ? 'Idempotency giúp retry an toàn khi client không chắc request trước đã hoàn tất.'
        : 'Không có idempotency, retry duplicate có thể nhân đôi side effect.'
      : 'Retry chỉ an toàn khi hiểu retryable error và boundary của side effect.',
  };
}
