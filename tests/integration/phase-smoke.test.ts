import request from 'supertest';
import { describe, expect, it } from 'vitest';

const gatewayUrl = process.env.GATEWAY_BASE_URL || 'http://localhost:8000';
const authServiceUrl = process.env.AUTH_SERVICE_BASE_URL || 'http://localhost:3001';
const courseServiceUrl = process.env.COURSE_SERVICE_BASE_URL || 'http://localhost:3002';
const mediaServiceUrl = process.env.MEDIA_SERVICE_BASE_URL || 'http://localhost:3004';
const paymentServiceUrl = process.env.PAYMENT_SERVICE_BASE_URL || 'http://localhost:3003';
const learningServiceUrl = process.env.LEARNING_SERVICE_BASE_URL || 'http://localhost:3006';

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

  it('auth service health should return ApiResponse success', async () => {
    const response = await request(authServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('course service health should return ApiResponse success', async () => {
    const response = await request(courseServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('media service health should return ApiResponse success', async () => {
    const response = await request(mediaServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('payment service health should return ApiResponse success', async () => {
    const response = await request(paymentServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('learning service health should return ApiResponse success', async () => {
    const response = await request(learningServiceUrl).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  it('gateway should block protected course route without token', async () => {
    const response = await request(gatewayUrl).get('/course/api/instructor/courses');
    expect(response.status).toBe(401);
    expectApiFailure(response.body);
  });

  it('gateway should block payment order create without token', async () => {
    const response = await request(gatewayUrl)
      .post('/payment/api/orders')
      .send({ courseId: '00000000-0000-4000-8000-000000000001' });
    expect(response.status).toBe(401);
    expectApiFailure(response.body);
  });

  it('learning internal enrollment check rejects missing internal secret', async () => {
    const response = await request(learningServiceUrl)
      .get('/internal/enrollment/check')
      .query({ userId: 'user-1', courseId: '00000000-0000-4000-8000-000000000001' });
    expect([401, 403]).toContain(response.status);
    expectApiFailure(response.body);
  });
});
