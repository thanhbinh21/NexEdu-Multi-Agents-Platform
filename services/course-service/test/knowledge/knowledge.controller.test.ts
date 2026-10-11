import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { AuthGuard, InternalGuard, RoleGuard, ROLES_METADATA_KEY } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { KnowledgeController } from '../../src/knowledge/knowledge.controller.js';

describe('KnowledgeController route boundaries', () => {
  it('leaves published reads public and protects every canonical write for Admin', () => {
    const publicRoutes = ['listPublic', 'getPublic', 'expandPublic'] as const;
    for (const method of publicRoutes) {
      const handler = KnowledgeController.prototype[method];
      expect(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []).toEqual([]);
      expect(Reflect.getMetadata('method', handler)).toBe(0);
    }

    const adminRoutes = [
      'getState', 'listAdmin', 'importDataset', 'createNode', 'updateNode', 'createRelationship',
      'updateRelationship', 'deleteRelationship', 'reviewGraph', 'publishGraph', 'archiveNode',
    ] as const;
    for (const method of adminRoutes) {
      const handler = KnowledgeController.prototype[method];
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([AuthGuard, ActiveAccountGuard, RoleGuard]);
      expect(Reflect.getMetadata(ROLES_METADATA_KEY, handler)).toEqual(['ADMIN']);
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBeTruthy();
    }
  });

  it('requires the internal secret guard for Learning snapshots', () => {
    for (const method of ['internalSnapshot', 'internalNode'] as const) {
      expect(Reflect.getMetadata(GUARDS_METADATA, KnowledgeController.prototype[method])).toEqual([InternalGuard]);
    }
  });

  it('returns API errors instead of exposing server exceptions', async () => {
    const controller = new KnowledgeController({
      listPublic: vi.fn().mockRejectedValue(new Error('private database detail')),
    } as any);
    const response: any = { statusCode: 0, body: null, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return body; } };

    await controller.listPublic({ headers: { 'x-trace-id': 'trace-knowledge' }, query: {} } as any, response);

    expect(response.statusCode).toBe(503);
    expect(response.body).toMatchObject({ success: false, code: 503, trace_id: 'trace-knowledge' });
    expect(response.body.message).not.toContain('private database detail');
  });
});
