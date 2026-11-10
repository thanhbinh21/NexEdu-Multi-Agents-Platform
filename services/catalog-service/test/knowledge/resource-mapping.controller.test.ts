import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { AuthGuard, RoleGuard, ROLES_METADATA_KEY } from '@lms/nestjs-common';
import { KnowledgeResourceMappingController } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.controller.js';

describe('KnowledgeResourceMappingController access boundaries', () => {
  it('keeps only the public resource projection unguarded', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, KnowledgeResourceMappingController.prototype.listPublic) ?? []).toEqual([]);
    expect(Reflect.getMetadata(PATH_METADATA, KnowledgeResourceMappingController.prototype.listPublic)).toBeTruthy();
  });

  it('requires an active Creator for mapping proposals and an active Admin for adjudication', () => {
    for (const method of ['listResources', 'listCreator', 'create', 'replace', 'withdraw'] as const) {
      const handler = KnowledgeResourceMappingController.prototype[method];
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([AuthGuard, ActiveAccountGuard, RoleGuard]);
      expect(Reflect.getMetadata(ROLES_METADATA_KEY, handler)).toEqual(['CREATOR']);
    }
    for (const method of ['listAdmin', 'review', 'adminReplace', 'adminWithdraw'] as const) {
      const handler = KnowledgeResourceMappingController.prototype[method];
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([AuthGuard, ActiveAccountGuard, RoleGuard]);
      expect(Reflect.getMetadata(ROLES_METADATA_KEY, handler)).toEqual(['ADMIN']);
    }
  });

  it('returns the public mapping array without resource bodies', async () => {
    const controller = new KnowledgeResourceMappingController({ listPublic: vi.fn().mockResolvedValue([{ id: 'map-1', title: 'Docs' }]) } as any);
    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await controller.listPublic('unit.java', { params: { id: 'unit.java' }, headers: { 'x-trace-id': 'trace-1' } } as any, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: [{ id: 'map-1', title: 'Docs' }], trace_id: 'trace-1' }));
  });
});
