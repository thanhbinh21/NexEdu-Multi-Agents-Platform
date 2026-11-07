import { describe, expect, it } from 'vitest';
import { toReconciliationFailureResponse } from '../../src/reconciliation/reconciliation.controller.js';
import { ReconciliationCommandError } from '../../src/reconciliation/reconciliation.service.js';

describe('reconciliation API failures', () => {
  it('maps owner-service details to a safe, actionable message', () => {
    const internalError = new ReconciliationCommandError(
      503,
      'Learning owner failed: DATABASE_URL=hidden at internal/module.ts:42',
    );

    const response = toReconciliationFailureResponse(internalError, 'trace-safe-error');

    expect(response).toEqual({
      success: false,
      code: 503,
      message: 'Chưa tải được dữ liệu đối soát. Hãy thử lại sau.',
      data: null,
      trace_id: 'trace-safe-error',
    });
    expect(JSON.stringify(response)).not.toContain('DATABASE_URL');
    expect(JSON.stringify(response)).not.toContain('internal/module.ts');
  });
});
