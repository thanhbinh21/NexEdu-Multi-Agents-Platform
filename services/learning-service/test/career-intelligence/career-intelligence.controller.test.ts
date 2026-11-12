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

    expect(res.body).toEqual({ success: true, code: 200, message: 'Career capabilities loaded', data: capabilities, trace_id: 'trace-1' });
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
      message: 'JD_URL_IMPORT_DISABLED_PASTE_TEXT',
      data: null,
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

    expect(service.match).toHaveBeenCalledWith('student-1', input);
    expect(res.body.data).toEqual(result);
  });

  it('denies Creator access before invoking career services', async () => {
    const service: any = { capabilities: vi.fn() };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('CREATOR');

    await controller.capabilities(req, res);

    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ success: false, code: 403, message: 'CAREER_ROLE_FORBIDDEN', data: null, trace_id: 'trace-1' });
    expect(service.capabilities).not.toHaveBeenCalled();
  });

  it('keeps typed career errors inside the API envelope', async () => {
    const service: any = { match: vi.fn(async () => { throw new CareerIntelligenceError('INVALID_CAREER_MATCH', 400); }) };
    const controller = new CareerIntelligenceController(service);
    const { req, res } = http('STUDENT', { requirements: [] });

    await controller.match(req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ success: false, code: 400, message: 'INVALID_CAREER_MATCH', data: null, trace_id: 'trace-1' });
  });
});
