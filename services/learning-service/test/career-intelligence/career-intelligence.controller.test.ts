import { describe, expect, it, vi } from 'vitest';
import { CareerIntelligenceController } from '../../src/modules/roadmap-knowledge/career-intelligence/career-intelligence.controller.js';
import { CareerIntelligenceError } from '../../src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.js';

function http(role = 'STUDENT', body?: unknown) {
  const req: any = {
    headers: { 'x-user-id': 'student-1', 'x-user-role': role, 'x-trace-id': 'trace-1' },
    params: {}, query: {}, body, method: 'POST', url: '/',
  };
  const res: any = {
    locals: {},
    status: vi.fn(function (this: any, status: number) { this.statusCode = status; return this; }),
    json: vi.fn(function (this: any, body: unknown) { this.body = body; return this; }),
  };
  return { req, res };
}

describe('CareerIntelligenceController', () => {
  it('returns provider capabilities in the shared response envelope', async () => {
    const capabilities = { provider: { id: 'gemini', name: 'Google Gemini Free', model: 'test-model', configured: false, consentTermsAvailable: false, consentTermsVersion: '', consentDisclosure: '' } };
    const service: any = { capabilities: vi.fn(() => capabilities) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http();

    await controller.capabilities(req, res);

    expect(res.body).toEqual({ success: true, code: 200, message: 'Đã tải khả năng hỗ trợ Career AI.', data: capabilities, trace_id: 'trace-1' });
  });

  it('passes only the submitted URL and authenticated actor to the public JD importer', async () => {
    const result = { source: { kind: 'JD', text: 'A public job description with enough text to review.' } };
    const service: any = { importJd: vi.fn(async () => result) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('STUDENT', { url: 'https://jobs.example.test/role' });

    await controller.importJdUrl(req, res);

    expect(service.importJd).toHaveBeenCalledWith('student-1', 'https://jobs.example.test/role');
    expect(res.body.data).toEqual(result);
  });

  it('returns the typed URL-disabled recovery code inside the shared envelope', async () => {
    const service: any = { importJd: vi.fn(async () => { throw new CareerIntelligenceError('JD_URL_IMPORT_DISABLED_PASTE_TEXT', 503); }) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('STUDENT', { url: 'https://jobs.example.test/role' });

    await controller.importJdUrl(req, res);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({
      success: false,
      code: 503,
      message: 'Chưa thể nhập JD từ liên kết. Bạn có thể dán nội dung JD để tiếp tục.',
      data: { reason: 'JD_URL_IMPORT_DISABLED_PASTE_TEXT' },
      trace_id: 'trace-1',
    });
  });

  it('passes reviewed source text to analysis without changing the payload', async () => {
    const input = { sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: false };
    const service: any = { analyzeCareerSources: vi.fn(async () => ({ requirements: [], provider: { requested: false, used: false, status: 'OFF' } })) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('STUDENT', input);

    await controller.analyze(req, res);

    expect(service.analyzeCareerSources).toHaveBeenCalledWith('student-1', input, 'trace-1');
    expect(res.body.success).toBe(true);
  });

  it('passes confirmed matching input to the deterministic matcher for Admin actors', async () => {
    const input = { requirements: [] };
    const result = { requirements: [], mappings: [], recommendations: [] };
    const service: any = { match: vi.fn(async () => result) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('ADMIN', input);

    await controller.match(req, res);

    expect(service.match).toHaveBeenCalledWith('student-1', input, 'trace-1');
    expect(res.body.data).toEqual(result);
  });

  it.each(['CREATOR', 'LEARNER', 'ADMIN'])('serves Career AI for the authenticated %s', async role => {
    const service: any = { capabilities: vi.fn(async () => ({ enabled: true })) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http(role);

    await controller.capabilities(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, code: 200, data: { enabled: true }, trace_id: 'trace-1' });
    expect(service.capabilities).toHaveBeenCalledWith('trace-1');
  });

  it('keeps typed career errors inside the API envelope', async () => {
    const service: any = { match: vi.fn(async () => { throw new CareerIntelligenceError('INVALID_CAREER_MATCH', 400); }) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('STUDENT', { requirements: [] });

    await controller.match(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: { reason: 'INVALID_CAREER_MATCH' }, trace_id: 'trace-1' });
    expect(res.body.message).not.toContain('INVALID_CAREER_MATCH');
  });

  it('binds generation to the authenticated actor and exposes safe UNKNOWN recovery text', async () => {
    const service = { generateRoadmap: vi.fn(async () => { throw new CareerIntelligenceError('CAREER_GENERATION_UNKNOWN', 409); }) };
    const controller = new CareerIntelligenceController(service as never);
    const { req, res } = http('ADMIN', { actorId: 'forged' });
    await controller.generateRoadmap(req, res);
    expect(service.generateRoadmap).toHaveBeenCalledWith('student-1', req.body, 'trace-1');
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('chưa được xác định');
    expect(res.body.data).toEqual({ reason: 'CAREER_GENERATION_UNKNOWN' });
  });
});
