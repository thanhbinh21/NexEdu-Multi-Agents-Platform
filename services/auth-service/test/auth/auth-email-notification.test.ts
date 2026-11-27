import { afterEach, describe, expect, it, vi } from 'vitest';
import { postAuthEmailNotification } from '../../src/auth/auth-email-notification';

const mocks = vi.hoisted(() => ({ fetchWithTimeout: vi.fn(), internalHeaders: vi.fn(() => ({ 'x-internal-service': 'auth-service' })) }));
vi.mock('../../src/lib/http', () => ({ fetchWithTimeout: mocks.fetchWithTimeout }));
vi.mock('../../src/lib/env', () => ({ getEnv: () => ({ PLATFORM_SERVICE_URL: 'http://notification.test/', INTERNAL_SERVICE_SECRET: 'test-secret' }) }));
vi.mock('@lms/nestjs-common', async (importOriginal) => ({ ...await importOriginal<object>(), internalHeaders: mocks.internalHeaders }));

describe('postAuthEmailNotification', () => {
  afterEach(() => vi.clearAllMocks());

  it('uses bounded internal POST with idempotency and preserves the Notification envelope', async () => {
    const payload = { email: 'dev@example.test', token: 'one-time-token' };
    mocks.fetchWithTimeout.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, code: 200, data: { messageId: 'message-1', simulated: false } }), { status: 200 }));

    await expect(postAuthEmailNotification('/internal/notification/password-reset-email', payload, 'reset-1', 'trace-1')).resolves.toEqual({ messageId: 'message-1', simulated: false });

    expect(mocks.fetchWithTimeout).toHaveBeenCalledWith('http://notification.test/internal/notification/password-reset-email', expect.objectContaining({
      method: 'POST', body: JSON.stringify(payload),
      headers: expect.objectContaining({ 'Idempotency-Key': 'reset-1', 'x-internal-service': 'auth-service' }),
    }), 20_000);
  });

  it('keeps only status and Notification error data available to the existing allowlisted error mapper', async () => {
    mocks.fetchWithTimeout.mockResolvedValueOnce(new Response(JSON.stringify({ success: false, code: 422, data: { reason: 'AUTH_EMAIL_REJECTED' } }), { status: 422 }));

    await expect(postAuthEmailNotification('/internal/notification/email-verification', {}, 'verify-1', 'trace-1')).rejects.toMatchObject({
      response: { status: 422, data: { data: { reason: 'AUTH_EMAIL_REJECTED' } } },
    });
  });
});
