import { afterEach, expect, it, vi } from 'vitest';
import { callApi } from '@/lib/server/api-client';
import { retryAdminNotificationAction, retryNotificationBroadcastAction, sendDirectAdminNotificationAction } from '@/app/actions/admin/ops';

vi.mock('@/lib/server/api-client', () => ({ callApi: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const input = { recipientUserId: 'one', channel: 'EMAIL', title: 'Test', body: 'Message' } as const;
const api = vi.mocked(callApi);
const commands = () => api.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).commandId);
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('passes the caller command to Platform unchanged', async () => {
  const commandId = crypto.randomUUID();
  api.mockResolvedValueOnce({ success: false, code: 503, message: '', data: null, trace_id: '' });
  await sendDirectAdminNotificationAction({ ...input, commandId });
  expect(commands()).toEqual([commandId]);
});

it('keeps the key on ACK loss and uncertainty, then rotates after a definite outcome', async () => {
  const { sendDirectNotification } = await import('./direct-notification');
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => store.get(key),
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
  const response = (emailOutcome: string) => ({
    success: true, code: 201, message: '', trace_id: '', data: { emailOutcome, notification: { userId: 'one', id: 'id' } },
  });
  api.mockRejectedValueOnce(new Error('connection'))
    .mockResolvedValueOnce(response('UNCERTAIN'))
    .mockResolvedValueOnce(response('DISABLED_BY_CONFIG'))
    .mockResolvedValueOnce(response('SENT'));
  expect((await sendDirectNotification(input)).done).toBe(false);
  expect((await sendDirectNotification(input)).done).toBe(false);
  expect(await sendDirectNotification(input)).toMatchObject({ done: true, kind: 'error', text: 'Kênh email đang tắt.' });
  await sendDirectNotification(input);
  const [first, retry, readback, fresh] = commands();
  expect([retry, readback]).toEqual([first, first]);
  expect(fresh).not.toBe(first);
  expect(store.size).toBe(0);
});

it('explains that a blocked batch needs review', async () => {
  api.mockResolvedValueOnce({ success: false, code: 409, message: '', data: null, trace_id: '' });
  expect((await retryNotificationBroadcastAction('id')).message).toContain('đối chiếu');
});

it.each(['FAILED', 'PENDING'])('does not report a %s retry as successful', async status => {
  api.mockResolvedValueOnce({ success: true, code: 200, message: '', data: { id: 'id', status }, trace_id: '' });
  expect(await retryAdminNotificationAction('id')).toMatchObject({ success: false, data: null });
});

it.each(['EARNING_AVAILABLE', 'ENROLLMENT_CREATED'])('offers safe retry for %s email only', async type => {
  const { canRetryNotification } = await import('./direct-notification');
  const item = { type, channel: 'EMAIL', status: 'FAILED', sourceResourceType: 'DUAL_NOTIFICATION', lastError: 'EMAIL_DELIVERY_RETRYABLE' };
  expect(canRetryNotification(item as never)).toBe(true);
  expect(canRetryNotification({ ...item, status: 'SENT' } as never)).toBe(false);
  expect(canRetryNotification({ ...item, channel: 'IN_APP' } as never)).toBe(false);
  expect(canRetryNotification({ ...item, lastError: 'EMAIL_DELIVERY_UNCERTAIN' } as never)).toBe(false);
  expect(canRetryNotification({ ...item, lastError: 'EMAIL_DISABLED_BY_CONFIG' } as never)).toBe(false);
});

it('does not replay a historical held-earning notification', async () => {
  const { canRetryNotification } = await import('./direct-notification');
  const item = {
    type: 'EARNING_HELD', channel: 'EMAIL', status: 'FAILED', sourceResourceType: 'DUAL_NOTIFICATION',
    lastError: 'EMAIL_DELIVERY_RETRYABLE',
  };
  expect(canRetryNotification(item as never)).toBe(false);
});
