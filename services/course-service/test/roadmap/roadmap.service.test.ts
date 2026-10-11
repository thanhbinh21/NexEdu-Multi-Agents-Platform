import {beforeEach,describe,it,expect,vi} from 'vitest';
import {emptyRoadmapDataset} from '@lms/types';
import {RoadmapService} from '../../src/roadmap/roadmap.service.js';
let state:any,service:RoadmapService;
beforeEach(()=>{state={id:'canonical',revision:0,status:'DRAFT',draftDataset:emptyRoadmapDataset(),publishedDataset:null,editedBy:[],reviewedBy:null,reviewNote:null,reviewedHash:null};const prisma:any={roadmapCatalogState:{upsert:vi.fn(async()=>state),update:vi.fn(async({data}:any)=>{for(const [key,value] of Object.entries(data))state[key]=key==='revision'?state.revision+(value as any).increment:value;return state;})},$transaction:async(fn:any)=>fn(prisma)};service=new RoadmapService(prisma,{resolvePublishedResource:vi.fn()} as any);});
describe('canonical Roadmap workflow',()=>{
 it('keeps edits private until independent review/publish and invalidates review on every save',async()=>{
   const dataset=emptyRoadmapDataset();dataset.id='catalog.updated';await service.replaceDraft('editor',dataset,0);
   expect((await service.getInternalSnapshot()).dataset.id).toBe('nexedu-roadmaps');
   await expect(service.publish('editor',1)).rejects.toMatchObject({code:'REVIEW_REQUIRED'});
   await expect(service.review('editor',1,'Self review note')).rejects.toMatchObject({code:'REVIEWER_IS_EDITOR'});
   await service.review('reviewer',1,'Technical independent actor review');await service.publish('editor',1);
   expect((await service.getInternalSnapshot()).dataset.id).toBe('catalog.updated');
   await service.replaceDraft('editor',dataset,1);expect(state.status).toBe('DRAFT');expect(state.reviewedHash).toBeNull();
 });
 it('rejects stale CAS and malformed input without overwriting the saved draft',async()=>{await service.replaceDraft('editor',emptyRoadmapDataset(),0);await expect(service.replaceDraft('editor',emptyRoadmapDataset(),0)).rejects.toMatchObject({code:'REVISION_CONFLICT'});await expect(service.replaceDraft('editor',{schemaVersion:2},1)).rejects.toMatchObject({code:'INVALID_DATASET'});expect(state.revision).toBe(1);});
 it('binds review to the exact draft and refuses storage tampering',async()=>{await service.replaceDraft('editor',emptyRoadmapDataset(),0);await service.review('reviewer',1,'Independent technical review');state.draftDataset.id='tampered.catalog';await expect(service.publish('editor',1)).rejects.toMatchObject({code:'REVIEW_REQUIRED'});});
});
