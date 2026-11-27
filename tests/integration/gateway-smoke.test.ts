import request from 'supertest';
import { describe, expect, it } from 'vitest';

const gatewayUrl = process.env.GATEWAY_BASE_URL || 'http://localhost:8000';
const authServiceUrl = process.env.AUTH_SERVICE_BASE_URL || 'http://localhost:3001';
const courseServiceUrl = process.env.COURSE_SERVICE_BASE_URL || 'http://localhost:3002';
const platformServiceUrl = process.env.PLATFORM_SERVICE_BASE_URL || 'http://localhost:3004';
const paymentServiceUrl = process.env.PAYMENT_SERVICE_BASE_URL || 'http://localhost:3003';
const learningServiceUrl = process.env.LEARNING_SERVICE_BASE_URL || 'http://localhost:3006';
const runServiceHealthChecks = process.env.RUN_SERVICE_SMOKE === 'true';

function expectApiFailure(body: Record<string, unknown>) {
  expect(body).toMatchObject({
    success: false,
  });
  expect(body).toHaveProperty('code');
  expect(body).toHaveProperty('message');
  expect(body).toHaveProperty('data');
  expect(body).toHaveProperty('trace_id');
}

describe('Gateway and service smoke tests', () => {
  it('gateway health should return ApiResponse success', async () => {
    const response = await request(gatewayUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it.skipIf(!runServiceHealthChecks)('auth service health should return ApiResponse success', async () => {
    const response = await request(authServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it.skipIf(!runServiceHealthChecks)('course service health should return ApiResponse success', async () => {
    const response = await request(courseServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it.skipIf(!runServiceHealthChecks)('media service health should return ApiResponse success', async () => {
    const response = await request(platformServiceUrl).get('/media/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it.skipIf(!runServiceHealthChecks)('payment service health should return ApiResponse success', async () => {
    const response = await request(paymentServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it.skipIf(!runServiceHealthChecks)('learning service health should return ApiResponse success', async () => {
    const response = await request(learningServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('gateway should block protected course route without token', async () => {
    const response = await request(gatewayUrl).get('/course/api/instructor/courses');
    expect(response.status).toBe(401);
    expectApiFailure(response.body);
  });

  it('public OTP commands reach Auth validation while security commands reject forged identity', async () => {
    for (const path of ['/auth/email/verify', '/auth/email/resend']) {
      const response = await request(gatewayUrl).post(path).send({});
      expect(response.status).toBe(400);
      expectApiFailure(response.body);
    }
    for (const path of ['/auth/session', '/auth/security']) {
      const response = await request(gatewayUrl).get(path)
        .set('x-user-id', 'forged').set('x-user-role', 'ADMIN');
      expect(response.status).toBe(401);
      expectApiFailure(response.body);
    }
    const internal = await request(gatewayUrl).get('/auth/internal/users/fake')
      .set('x-user-id', 'forged').set('x-user-role', 'ADMIN');
    expect(internal.status).toBe(404);
    expectApiFailure(internal.body);
    const link = await request(gatewayUrl).get('/auth/google/link')
      .set('x-user-id', 'forged').set('x-user-role', 'ADMIN');
    expect(link.status).toBe(401);
  });

  it('gateway should block payment order create without token', async () => {
    const response = await request(gatewayUrl)
      .post('/payment/api/orders')
      .send({ courseId: '00000000-0000-4000-8000-000000000001' });
    expect(response.status).toBe(401);
    expectApiFailure(response.body);
  });

  it('gateway fallback denial keeps the complete ApiResponse envelope', async () => {
    const response = await request(gatewayUrl).get('/instructor/courses');
    expect(response.status).toBe(401);
    expectApiFailure(response.body);
  });

  it('gateway unknown route keeps the complete ApiResponse envelope', async () => {
    const response = await request(gatewayUrl).get('/missing-route-smoke');
    expect(response.status).toBe(404);
    expectApiFailure(response.body);
  });

  it.skipIf(!runServiceHealthChecks)('learning internal enrollment check rejects missing internal secret', async () => {
    const response = await request(learningServiceUrl)
      .get('/internal/enrollment/check')
      .query({ userId: 'user-1', courseId: '00000000-0000-4000-8000-000000000001' });
    expect([401, 403]).toContain(response.status);
    expectApiFailure(response.body);
  });

  it.skipIf(!runServiceHealthChecks)('notification service health should return ApiResponse success', async () => {
    const response = await request(platformServiceUrl).get('/notification/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

});
