import { describe, expect, it, vi } from 'vitest';
import { PATH_METADATA } from '@nestjs/common/constants';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { SERVICE_PURPOSE_METADATA_KEY, SERVICE_SCOPES_METADATA_KEY, ServiceTokenGuard } from '@lms/nestjs-common';
import { RoadmapController } from '../../src/modules/roadmap-catalog/api/roadmap.controller.js';
import { RoadmapError } from '../../src/modules/roadmap-catalog/application/roadmap.service.js';
import { EditorialMappingModule } from '../../src/modules/editorial-mapping/editorial-mapping.module.js';
import { RoadmapCatalogModule } from '../../src/modules/roadmap-catalog/roadmap-catalog.module.js';
import { RoadmapService } from '../../src/modules/roadmap-catalog/application/roadmap.service.js';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { CreatorItemMappingController } from '../../src/modules/editorial-mapping/api/creator-item-mapping.controller.js';
import { CreatorResourceController } from '../../src/modules/editorial-mapping/api/creator-resource.controller.js';
import { CreatorItemMappingService } from '../../src/modules/editorial-mapping/application/creator-item-mapping.service.js';
import { CreatorResourceResolver } from '../../src/modules/editorial-mapping/application/creator-resource-resolver.js';
import { KnowledgeResourceCompatibilityModule } from '../../src/modules/editorial-mapping/knowledge-compat/knowledge-resource-compatibility.module.js';
import { KnowledgeResourceMappingController } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.controller.js';
import { KnowledgeResourceMappingService } from '../../src/modules/editorial-mapping/knowledge-compat/resource-mapping.service.js';
const request = (body?: unknown): any => ({headers:{'x-trace-id':'trace-roadmap','x-user-id':'editor'},body});
function response(): any {return {statusCode:0,body:null,status(code:number){this.statusCode=code;return this;},json(body:unknown){this.body=body;return this;}};}
describe('canonical Roadmap API',()=>{
 it('registers canonical state and routes in RoadmapCatalogModule',()=>{
  expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS,EditorialMappingModule)).toContain(RoadmapCatalogModule);
  expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS,RoadmapCatalogModule)).toContain(RoadmapController);
  expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS,RoadmapCatalogModule)).toContain(RoadmapService);
  expect(Reflect.getMetadata(MODULE_METADATA.EXPORTS,RoadmapCatalogModule)).toContain(RoadmapService);
  expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS,RoadmapCatalogModule)).toContain(KnowledgeResourceCompatibilityModule);
  expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS,EditorialMappingModule)).toContain(KnowledgeResourceCompatibilityModule);
  expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS,EditorialMappingModule)).toEqual(expect.arrayContaining([
   CreatorItemMappingController,CreatorResourceController,
  ]));
  expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS,EditorialMappingModule)).toEqual(expect.arrayContaining([
   CreatorItemMappingService,CreatorResourceResolver,
  ]));
  expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS,KnowledgeResourceCompatibilityModule)).toContain(KnowledgeResourceMappingController);
  expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS,KnowledgeResourceCompatibilityModule)).toContain(KnowledgeResourceMappingService);
 });
 it('serves one internal snapshot contract',async()=>{
  const snapshot={dataset:{id:'catalog'}};const service={getInternalSnapshot:vi.fn().mockResolvedValue(snapshot)};
  const controller=new RoadmapController(service as any);const res=response();await controller.internalSnapshot(request(),res);
  expect(service.getInternalSnapshot).toHaveBeenCalledWith();expect(res.body).toMatchObject({success:true,code:200,trace_id:'trace-roadmap',data:snapshot});
  expect(Reflect.getMetadata(PATH_METADATA,RoadmapController.prototype.internalSnapshot)).toBe('internal/roadmaps/snapshot');
 });
 it('serves the public Agent projection through its dedicated service scope',async()=>{
  const snapshot={dataset:{id:'catalog',roadmaps:[]},fingerprint:'a'.repeat(64)};const service={getAgentPublicSnapshot:vi.fn().mockResolvedValue(snapshot)};
  const controller=new RoadmapController(service as any);const res=response();await controller.internalAgentSnapshot(request(),res);
  expect(service.getAgentPublicSnapshot).toHaveBeenCalledWith();expect(res.body.data).toEqual(snapshot);
  expect(Reflect.getMetadata(PATH_METADATA,RoadmapController.prototype.internalAgentSnapshot)).toBe('internal/roadmaps/agent-snapshot');
  expect(Reflect.getMetadata(SERVICE_SCOPES_METADATA_KEY,RoadmapController.prototype.internalAgentSnapshot)).toEqual(['course:agent-public:read']);
  expect(Reflect.getMetadata(SERVICE_PURPOSE_METADATA_KEY,RoadmapController.prototype.internalAgentSnapshot)).toBe('course-agent-snapshot');
  expect(Reflect.getMetadata(GUARDS_METADATA,RoadmapController.prototype.internalAgentSnapshot)).toContain(ServiceTokenGuard);
 });
 it('validates writes and forwards identity and CAS',async()=>{
  const service={replaceDraft:vi.fn().mockResolvedValue({revision:3})};const controller=new RoadmapController(service as any);
  const invalid=response();await controller.replaceDraft(request({dataset:{}}),invalid);expect(invalid.statusCode).toBe(400);expect(service.replaceDraft).not.toHaveBeenCalled();
  const res=response();await controller.replaceDraft(request({dataset:{id:'catalog'},expectedRevision:2}),res);
  expect(service.replaceDraft).toHaveBeenCalledWith('editor',{id:'catalog'},2);expect(res.body.data.revision).toBe(3);
 });
 it('returns conflicts and availability failures in ApiResponse',async()=>{
  const service={publish:vi.fn().mockRejectedValue(new RoadmapError('REVIEW_REQUIRED',409,'Review required')),getAdminState:vi.fn().mockRejectedValue(new Error('database details'))};
  const controller=new RoadmapController(service as any);const res=response();await controller.publish(request({expectedRevision:2}),res);expect(res.body).toMatchObject({success:false,code:409,data:null});
  const unavailable=response();await controller.getState(request(),unavailable);expect(unavailable.statusCode).toBe(503);expect(JSON.stringify(unavailable.body)).not.toContain('database details');
 });
});
