import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import { getAdminAuditLogsAction } from './audit';

describe('Admin audit log action', () => {
  beforeEach(() => vi.clearAllMocks());

  it('always scopes the Admin view to Admin actors and forwards the reason filter', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, data: { items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } } });

    await getAdminAuditLogsAction({ page: 1, limit: 20, reason: '  policy breach  ' });

    expect(callApiMock).toHaveBeenCalledWith(
      '/auth/admin/audit-logs?page=1&limit=20&actorRole=ADMIN&reason=policy+breach',
      { method: 'GET' },
      true,
    );
  });
});
