import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicDiscoveryController } from '../../src/modules/discovery/api/public-discovery.controller.js';
import { DiscoveryModule } from '../../src/modules/discovery/discovery.module.js';
import { PublicDiscoveryService } from '../../src/modules/discovery/application/public-discovery.service.js';
import { PublicDiscoveryV2Service } from '../../src/modules/discovery/application/public-discovery-v2.service.js';
import { AppModule } from '../../src/app.module.js';
import { MODULE_METADATA } from '@nestjs/common/constants';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

describe('PublicDiscoveryController', () => {
  it('registers discovery v1/v2 routes and services in the feature module', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule)).toContain(DiscoveryModule);
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, DiscoveryModule)).toContain(PublicDiscoveryController);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, DiscoveryModule)).toEqual(expect.arrayContaining([
      PublicDiscoveryService, PublicDiscoveryV2Service,
    ]));
  });

  const service = { search: vi.fn() };
  let controller: PublicDiscoveryController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new PublicDiscoveryController(service as any);
  });

  it('validates and forwards bounded public lexical query parameters', async () => {
    service.search.mockResolvedValue({ items: [], total: 0 });
    const res = response();

    await controller.search({
      headers: { 'x-trace-id': 'trace-discovery-search' },
      query: { q: '  HTTP recovery  ', kind: 'COURSE', page: '2', limit: '17' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(service.search).toHaveBeenCalledWith({ query: 'HTTP recovery', kind: 'COURSE', page: 2, limit: 17, traceId: 'trace-discovery-search' });
    expect(res.body).toMatchObject({ success: true, code: 200, trace_id: 'trace-discovery-search', data: { items: [], total: 0 } });
  });

  it('rejects malformed queries before candidate reads', async () => {
    const res = response();

    await controller.search({ headers: {}, query: { q: ' ', kind: 'ADMIN', page: '0', limit: '999' } } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: null });
    expect(service.search).not.toHaveBeenCalled();
  });

  it('validates and forwards current Course discovery filters on v2 without changing v1', async () => {
    const discoveryV2 = { search: vi.fn().mockResolvedValue({ items: [], total: 0 }) };
    controller = new PublicDiscoveryController(service as any, discoveryV2 as any);
    const res = response();

    await controller.searchV2({
      headers: { 'x-trace-id': 'trace-discovery-v2' },
      query: { q: 'Java backend', kind: 'COURSE', level: 'INTERMEDIATE', price: 'PAID', page: '2', limit: '7' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(discoveryV2.search).toHaveBeenCalledWith({ query: 'Java backend', kind: 'COURSE', level: 'INTERMEDIATE', price: 'PAID', page: 2, limit: 7, traceId: 'trace-discovery-v2' });
  });

  it('rejects retired discovery kinds and filters before candidate reads', async () => {
    const discoveryV2 = { search: vi.fn() };
    controller = new PublicDiscoveryController(service as any, discoveryV2 as any);
    const res = response();

    await controller.searchV2({ headers: {}, query: { kind: 'PATH', roleKey: 'java-backend' } } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({ success: false, code: 400, data: null });
    expect(discoveryV2.search).not.toHaveBeenCalled();
  });
});
