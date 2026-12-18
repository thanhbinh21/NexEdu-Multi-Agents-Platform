import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {emptyRoadmapDataset,validateRoadmapDataset} from '@lms/types';
import {ROADMAP_DATASET} from '../../../../data/canonical/dataset.js';
import {RoadmapService} from '../../src/modules/roadmap-catalog/application/roadmap.service.js';
import {cacheGet,cacheInvalidate} from '@lms/cache';
vi.mock('@lms/cache',()=>({cacheGet:vi.fn(async(_key:string,load:()=>Promise<unknown>)=>load()),cacheInvalidate:vi.fn(async()=>{})}));
let state:any,service:RoadmapService,prisma:any;
afterEach(()=>vi.unstubAllEnvs());
beforeEach(()=>{state={id:'canonical',revision:0,status:'DRAFT',draftDataset:emptyRoadmapDataset(),publishedDataset:null,publishedAt:null,editedBy:[],reviewedBy:null,reviewNote:null,reviewedHash:null};prisma={roadmapCatalogState:{findUnique:vi.fn(async({select}:any)=>select?.publishedDataset?{publishedDataset:state.publishedDataset}:{revision:state.revision,status:state.status,publishedAt:state.publishedAt}),upsert:vi.fn(async()=>state),update:vi.fn(async({data}:any)=>{for(const [key,value] of Object.entries(data))state[key]=key==='revision'?state.revision+(value as any).increment:value;return state;})},$transaction:async(fn:any)=>fn(prisma)};service=new RoadmapService(prisma,{resolvePublishedResource:vi.fn()} as any);});
describe('canonical Roadmap workflow',()=>{
 it('does not cache a delayed old public projection under a newer publication fingerprint',async()=>{
   const old=emptyRoadmapDataset();old.id='publication.old';state.publishedDataset=old;
   let release!:()=>void;let bodyStarted!:()=>void;
   const blocked=new Promise<void>(resolve=>{release=resolve;});const started=new Promise<void>(resolve=>{bodyStarted=resolve;});
   let first=true;
   prisma.roadmapCatalogState.findUnique.mockImplementation(async({select}:any)=>{
     if(select?.publishedDataset){const snapshot=structuredClone(state.publishedDataset);if(first){first=false;bodyStarted();await blocked;}return {publishedDataset:snapshot};}
     return {revision:state.revision,status:state.status,publishedAt:state.publishedAt};
   });
   const delayed=service.listPublic();await started;
   const newer=emptyRoadmapDataset();newer.id='publication.new';state.publishedDataset=newer;state.revision=1;state.publishedAt=new Date('2026-10-11T01:00:00Z');
   expect((await service.getInternalSnapshot()).dataset.id).toBe('publication.new');
   release();await delayed;
   expect((await service.listPublic()).dataset.id).toBe('publication.new');
 });
 it('separates publication caches across database targets and shares pooled/direct keys for one target',async()=>{
   const keys:string[]=[];
   for(const host of ['ep-first-pooler.example.invalid','ep-first.example.invalid','ep-second.example.invalid','localhost:5432','localhost:5433']){
     vi.stubEnv('DATABASE_URL',`postgresql://fixture:fixture@${host}/neondb?schema=public`);
     vi.mocked(cacheGet).mockClear();
     await new RoadmapService(prisma,{resolvePublishedResource:vi.fn()} as any).getInternalSnapshot();
     keys.push(vi.mocked(cacheGet).mock.calls[0][0]);
   }
   expect(keys[0]).toBe(keys[1]);expect(keys[1]).not.toBe(keys[2]);
   expect(keys[3]).not.toBe(keys[4]);
   expect(keys.join(' ')).not.toContain('fixture');
 });
 it('invalidates a previously read publication when an independently reviewed draft is published',async()=>{
   vi.mocked(cacheGet).mockClear();vi.mocked(cacheInvalidate).mockClear();
   await service.getInternalSnapshot();const previousKey=vi.mocked(cacheGet).mock.calls[0][0];
   const dataset=emptyRoadmapDataset();dataset.id='new.publication';
   await service.replaceDraft('editor',dataset,0);await service.review('reviewer',1,'Independent review');await service.publish('editor',1);
   expect(cacheInvalidate).toHaveBeenCalledWith(previousKey);
   expect((await service.getInternalSnapshot()).dataset.id).toBe('new.publication');
   expect(vi.mocked(cacheGet).mock.calls.at(-1)?.[0]).not.toBe(previousKey);
 });
 it('uses existing Redis cache-aside for the publication body after a fresh metadata probe',async()=>{
   vi.mocked(cacheGet).mockClear();
   await service.getInternalSnapshot();
   expect(cacheGet).toHaveBeenCalledWith(expect.stringMatching(/^cache:roadmaps:published:[a-f0-9]{64}:[a-f0-9]{64}$/),expect.any(Function),300);
   expect(prisma.roadmapCatalogState.findUnique.mock.calls[0][0].select).toEqual({revision:true,status:true,publishedAt:true});
 });
 it('probes lightweight publication metadata on each read and loads published content only once per fingerprint',async()=>{
   await service.getInternalSnapshot();await service.getInternalSnapshot();
   expect(prisma.roadmapCatalogState.findUnique).toHaveBeenCalledTimes(3);
   expect(prisma.roadmapCatalogState.findUnique.mock.calls.map(([args]:any[])=>args.select)).toEqual([
     {revision:true,status:true,publishedAt:true},
     {publishedDataset:true},
     {revision:true,status:true,publishedAt:true},
   ]);
   expect(prisma.roadmapCatalogState.upsert).not.toHaveBeenCalled();
 });
 it('coalesces concurrent publication loads and returns independent snapshots',async()=>{
   await service.replaceDraft('editor',emptyRoadmapDataset(),0);await service.review('reviewer',1,'Independent technical review');await service.publish('editor',1);
   const dataset=emptyRoadmapDataset();dataset.id='published.current';state.publishedDataset=dataset;
   let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve;});
   prisma.roadmapCatalogState.findUnique.mockImplementation(async({select}:any)=>{
     if(select?.publishedDataset){await pending;return {publishedDataset:state.publishedDataset};}
     return {revision:state.revision,status:state.status,publishedAt:state.publishedAt};
   });
   prisma.roadmapCatalogState.findUnique.mockClear();
   const first=service.getInternalSnapshot(),second=service.getInternalSnapshot();release();
   const [a,b]=await Promise.all([first,second]);
   expect(prisma.roadmapCatalogState.findUnique.mock.calls.filter(([args]:any[])=>args.select?.publishedDataset)).toHaveLength(1);
   expect(a.dataset.id).toBe('published.current');expect(b.dataset.id).toBe('published.current');
   expect(a.dataset).not.toBe(b.dataset);a.dataset.id='caller.mutation';
   expect((await service.getInternalSnapshot()).dataset.id).toBe('published.current');
 });
 it('does not return cached publication when the metadata probe fails',async()=>{
   expect((await service.getInternalSnapshot()).dataset.id).toBe('nexedu-roadmaps');
   prisma.roadmapCatalogState.findUnique.mockRejectedValueOnce(new Error('metadata unavailable'));
   await expect(service.getInternalSnapshot()).rejects.toThrow('metadata unavailable');
 });
 it('refreshes after another process publishes and retries content failures without stale data',async()=>{
   expect((await service.getInternalSnapshot()).dataset.id).toBe('nexedu-roadmaps');
   state.status='PUBLISHED';state.publishedAt=new Date('2026-10-11T00:00:00.000Z');
   const dataset=emptyRoadmapDataset();dataset.id='external.publish';state.publishedDataset=dataset;
   let failContent=true;prisma.roadmapCatalogState.findUnique.mockImplementation(async({select}:any)=>{
     if(select?.publishedDataset&&failContent){failContent=false;throw new Error('content unavailable');}
     return select?.publishedDataset?{publishedDataset:state.publishedDataset}:{revision:state.revision,status:state.status,publishedAt:state.publishedAt};
   });
   await expect(service.getInternalSnapshot()).rejects.toThrow('content unavailable');
   expect((await service.getInternalSnapshot()).dataset.id).toBe('external.publish');
 });
 it('keeps edits private until independent review/publish and invalidates review on every save',async()=>{
   const dataset=emptyRoadmapDataset();dataset.id='catalog.updated';await service.replaceDraft('editor',dataset,0);
   expect((await service.getInternalSnapshot()).dataset.id).toBe('nexedu-roadmaps');
   await expect(service.publish('editor',1)).rejects.toMatchObject({code:'REVIEW_REQUIRED'});
   await expect(service.review('editor',1,'Self review note')).rejects.toMatchObject({code:'REVIEWER_IS_EDITOR'});
   await service.review('reviewer',1,'Technical independent actor review');await service.publish('editor',1);
   expect((await service.getInternalSnapshot()).dataset.id).toBe('catalog.updated');
   await service.replaceDraft('editor',dataset,1);expect(state.status).toBe('DRAFT');expect(state.reviewedHash).toBeNull();
 });
 it('rejects renaming a published Item even when the replacement dataset updates every internal reference',async()=>{
   const original=structuredClone(ROADMAP_DATASET);
   await service.replaceDraft('editor',original,0);await service.review('reviewer',1,'Independent technical review');await service.publish('editor',1);
   const oldId=original.items.find(item=>original.roadmaps.some(roadmap=>roadmap.placements.some(placement=>placement.itemId===item.id)))!.id;
   const newId=`${oldId}.renamed`;
   const rename=(value:any):any=>typeof value==='string'?value===oldId?newId:value:Array.isArray(value)?value.map(rename):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,child])=>[key,rename(child)])):value;
   const renamed=rename(structuredClone(original));
   expect(validateRoadmapDataset(renamed)).toEqual([]);
   const result=await service.replaceDraft('next-editor',renamed,1).then(()=> 'accepted',(error:any)=>error.code);
   expect(result).toBe('STABLE_ITEM_ID');
   expect(state.draftDataset.items.some((item:any)=>item.id===oldId)).toBe(true);
   expect(state.draftDataset.items.some((item:any)=>item.id===newId)).toBe(false);
 });
 it('still permits deleting unpublished draft-only Items',async()=>{
   await service.replaceDraft('editor',structuredClone(ROADMAP_DATASET),0);
   await service.replaceDraft('editor',emptyRoadmapDataset(),1);
   expect(state.draftDataset.items).toEqual([]);
 });
 it('rejects stale CAS and malformed input without overwriting the saved draft',async()=>{await service.replaceDraft('editor',emptyRoadmapDataset(),0);await expect(service.replaceDraft('editor',emptyRoadmapDataset(),0)).rejects.toMatchObject({code:'REVISION_CONFLICT'});await expect(service.replaceDraft('editor',{schemaVersion:2},1)).rejects.toMatchObject({code:'INVALID_DATASET'});expect(state.revision).toBe(1);});
 it('binds review to the exact draft and refuses storage tampering',async()=>{await service.replaceDraft('editor',emptyRoadmapDataset(),0);await service.review('reviewer',1,'Independent technical review');state.draftDataset.id='tampered.catalog';await expect(service.publish('editor',1)).rejects.toMatchObject({code:'REVIEW_REQUIRED'});});
 it('avoids over-fetching publishedDataset during draft administrative operations',async()=>{
   await service.getAdminState();
   expect(prisma.roadmapCatalogState.upsert).toHaveBeenCalledWith(expect.objectContaining({
     select: {revision:true,status:true,draftDataset:true,reviewedBy:true,reviewNote:true,reviewedHash:true,editedBy:true},
   }));
 });
 it('reuses cached public dataset projection across public queries',async()=>{
   const first = await service.listPublic();
   const second = await service.getPublic('test-slug');
   // 2 lightweight metadata probes, but only 1 publishedDataset load
   expect(prisma.roadmapCatalogState.findUnique).toHaveBeenCalledTimes(3);
   expect(prisma.roadmapCatalogState.findUnique.mock.calls.filter(([args]: any[]) => args.select?.publishedDataset)).toHaveLength(1);
   expect(first.dataset.id).toBe('nexedu-roadmaps');
   expect(second).toBeNull();
 });
 it('returns only the current public Roadmap projection with a content fingerprint',async()=>{
   state.status='PUBLISHED';state.revision=3;state.publishedAt=new Date('2026-10-29T00:00:00.000Z');state.publishedDataset=structuredClone(ROADMAP_DATASET);
   service=new RoadmapService(prisma,{resolvePublishedResource:vi.fn()} as any);
   const first=await service.getAgentPublicSnapshot();
   const serialize=vi.spyOn(JSON,'stringify');
   const second=await service.getAgentPublicSnapshot();
   const fullWrites=serialize.mock.calls.filter(([value])=>value?.roadmaps);
   serialize.mockRestore();
   expect(fullWrites).toHaveLength(0);
   expect(second.fingerprint).toBe(first.fingerprint);
   expect(second.dataset).not.toBe(first.dataset);
   expect(first.dataset.roadmaps.every(roadmap=>roadmap.status==='PREVIEW'||roadmap.status==='SUPPORTED')).toBe(true);
   const visibleItems=new Set(first.dataset.roadmaps.flatMap(roadmap=>roadmap.placements.map(placement=>placement.itemId)));
   expect(first.dataset.items.every(item=>visibleItems.has(item.id))).toBe(true);
   expect(first.fingerprint).toMatch(/^[a-f0-9]{64}$/u);
   state.publishedDataset={...structuredClone(state.publishedDataset),id:'agent.catalog.changed'};
   service=new RoadmapService(prisma,{resolvePublishedResource:vi.fn()} as any);
   expect((await service.getAgentPublicSnapshot()).fingerprint).not.toBe(first.fingerprint);
 });
 it('refuses a public snapshot that exceeds the existing Roadmap dataset byte bound',async()=>{
   (service as any).getPublicDataset=vi.fn(async()=>({...emptyRoadmapDataset(),filler:'x'.repeat(7_500_001)}));
   await expect(service.getAgentPublicSnapshot()).rejects.toMatchObject({code:'AGENT_SNAPSHOT_TOO_LARGE',statusCode:503});
 });
});
