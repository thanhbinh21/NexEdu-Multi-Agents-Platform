import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { cacheGet, cacheInvalidate } from '@lms/cache';
import {
  type AgentPublicRoadmapSnapshot,
  emptyRoadmapDataset,
  validateRoadmapDataset,
  publicRoadmapDataset,
  type RoadmapDataset,
  type RoadmapAdminState,
  type RoadmapCatalogSnapshot,
  type RoadmapDetailView,
  type RoadmapItemView,
  type RoadmapSource,
  type RoadmapResource,
  type RoadmapItemResourceMapping,
  type RoadmapPremiumResourceSelector,
} from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';
export class RoadmapError extends Error { constructor(readonly code:string, readonly statusCode:number, message:string){super(message);} }
export function roadmapDraftHash(dataset:RoadmapDataset):string {
  const canonical=(v:unknown):string=>Array.isArray(v)?`[${v.map(canonical).join(',')}]`:v&&typeof v==='object'?`{${Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`:JSON.stringify(v);
  return crypto.createHash('sha256').update(canonical(dataset)).digest('hex');
}
@Injectable()
export class RoadmapService {
  private publicationCacheKey(fingerprint:string):string {
    const raw=process.env.DATABASE_URL||process.env.DIRECT_URL;
    let namespace='unconfigured';
    if(raw){const target=new URL(raw);namespace=JSON.stringify([target.hostname.replace('-pooler.','.'),target.port||'5432',target.pathname,target.searchParams.get('schema')||'public']);}
    return `cache:roadmaps:published:${crypto.createHash('sha256').update(namespace).digest('hex')}:${crypto.createHash('sha256').update(fingerprint).digest('hex')}`;
  }
  private readonly agentFingerprints=new WeakMap<RoadmapDataset,string>();
  private publishedFingerprint:string|null=null;
  private publishedDatasetCache:{fingerprint:string;dataset:RoadmapDataset}|null=null;
  private publishedPublicCache:{fingerprint:string;dataset:RoadmapDataset}|null=null;
  private readonly publishedDatasetLoads=new Map<string,Promise<RoadmapDataset>>();
  constructor(private readonly prisma:PrismaService){}
  private async state(tx:any){
    return tx.roadmapCatalogState.upsert({
      where:{id:'canonical'},
      create:{id:'canonical',draftDataset:emptyRoadmapDataset() as any},
      update:{},
      select:{revision:true,status:true,draftDataset:true,reviewedBy:true,reviewNote:true,reviewedHash:true,editedBy:true},
    });
  }
  private parse(raw:unknown):RoadmapDataset {const errors=validateRoadmapDataset(raw);if(errors.length)throw new RoadmapError('INVALID_DATASET',400,errors.slice(0,15).join('; '));return structuredClone(raw) as RoadmapDataset;}
  private view(state:any):RoadmapAdminState{return {revision:state.revision,status:state.status,reviewedBy:state.reviewedBy,reviewNote:state.reviewNote,editedBy:state.editedBy as string[],dataset:state.draftDataset as RoadmapDataset};}
  async getAdminState():Promise<RoadmapAdminState>{return this.view(await this.state(this.prisma));}
  async getCatalogRevision(): Promise<number> {
    const s = await this.state(this.prisma);
    return s.revision;
  }
  async getDraftDataset(): Promise<RoadmapDataset> {
    const s = await this.state(this.prisma);
    return structuredClone(s.draftDataset as RoadmapDataset);
  }

  async materializeApprovedMapping(
    tx: any,
    expectedCatalogRevision: number,
    adminId: string,
    materialization: {
      source: RoadmapSource;
      resource: RoadmapResource;
      itemResourceMapping: RoadmapItemResourceMapping;
    },
  ): Promise<{ newCatalogRevision: number }> {
    const currentState = await tx.roadmapCatalogState.findUnique({
      where: { id: 'canonical' },
      select: { revision: true, draftDataset: true, editedBy: true },
    });
    const currentRevision = currentState?.revision ?? 0;
    if (currentRevision !== expectedCatalogRevision) {
      throw new RoadmapError(
        'REVISION_CONFLICT',
        409,
        `Catalog revision mismatch: current ${currentRevision}, expected ${expectedCatalogRevision}`,
      );
    }

    const dataset = structuredClone((currentState?.draftDataset ?? emptyRoadmapDataset()) as RoadmapDataset);

    // 1. Source
    const existingSourceIndex = dataset.sources.findIndex((s) => s.id === materialization.source.id);
    if (existingSourceIndex >= 0) {
      dataset.sources[existingSourceIndex] = materialization.source;
    } else {
      dataset.sources.push(materialization.source);
    }

    // 2. Resource
    const existingResourceIndex = dataset.resources.findIndex((r) => r.id === materialization.resource.id);
    if (existingResourceIndex >= 0) {
      dataset.resources[existingResourceIndex] = materialization.resource;
    } else {
      dataset.resources.push(materialization.resource);
    }

    // 3. ItemResourceMapping
    const existingMappingIndex = dataset.itemResourceMappings.findIndex(
      (m) =>
        m.itemId === materialization.itemResourceMapping.itemId &&
        m.resourceId === materialization.itemResourceMapping.resourceId,
    );
    if (existingMappingIndex >= 0) {
      dataset.itemResourceMappings[existingMappingIndex] = materialization.itemResourceMapping;
    } else {
      dataset.itemResourceMappings.push(materialization.itemResourceMapping);
    }

    // Validate dataset integrity
    const errors = validateRoadmapDataset(dataset);
    if (errors.length > 0) {
      throw new RoadmapError('INVALID_DATASET', 400, `Materialized dataset invalid: ${errors.join('; ')}`);
    }

    const currentEditors = Array.isArray(currentState?.editedBy) ? (currentState.editedBy as string[]) : [];
    const nextEditors = currentEditors.includes(adminId) ? currentEditors : [...currentEditors, adminId];

    const updated = await tx.roadmapCatalogState.update({
      where: { id: 'canonical' },
      data: {
        draftDataset: dataset as any,
        revision: { increment: 1 },
        status: 'DRAFT',
        reviewedBy: null,
        reviewNote: null,
        reviewedHash: null,
        editedBy: nextEditors,
      },
      select: { revision: true },
    });

    return { newCatalogRevision: updated.revision };
  }

  async unmaterializeMapping(
    tx: any,
    expectedCatalogRevision: number,
    actorId: string,
    unmaterialization: {
      itemId: string;
      resourceId: string;
    },
  ): Promise<{ newCatalogRevision: number }> {
    const currentState = await tx.roadmapCatalogState.findUnique({
      where: { id: 'canonical' },
      select: { revision: true, draftDataset: true, editedBy: true },
    });
    const currentRevision = currentState?.revision ?? 0;
    if (currentRevision !== expectedCatalogRevision) {
      throw new RoadmapError(
        'REVISION_CONFLICT',
        409,
        `Catalog revision mismatch: current ${currentRevision}, expected ${expectedCatalogRevision}`,
      );
    }

    const dataset = structuredClone((currentState?.draftDataset ?? emptyRoadmapDataset()) as RoadmapDataset);

    // 1. Remove ItemResourceMapping
    const beforeCount = dataset.itemResourceMappings.length;
    dataset.itemResourceMappings = dataset.itemResourceMappings.filter(
      (m) => !(m.itemId === unmaterialization.itemId && m.resourceId === unmaterialization.resourceId),
    );

    if (dataset.itemResourceMappings.length === beforeCount) {
      return { newCatalogRevision: currentRevision };
    }

    // 2. Prune Resource if no other ItemResourceMapping references it
    const resourceStillUsed = dataset.itemResourceMappings.some((m) => m.resourceId === unmaterialization.resourceId);
    let prunedSourceId: string | null = null;
    if (!resourceStillUsed) {
      const removedResource = dataset.resources.find((r) => r.id === unmaterialization.resourceId);
      if (removedResource) {
        prunedSourceId = removedResource.sourceId;
        dataset.resources = dataset.resources.filter((r) => r.id !== unmaterialization.resourceId);
      }
    }

    // 3. Prune Source if no other Resource, item content source, or provenance references it
    if (prunedSourceId) {
      const sourceInResources = dataset.resources.some((r) => r.sourceId === prunedSourceId);
      const sourceInItems = dataset.items.some(
        (i) =>
          i.content.sourceIds.includes(prunedSourceId!) || i.provenance.sourceIds.includes(prunedSourceId!),
      );
      if (!sourceInResources && !sourceInItems) {
        dataset.sources = dataset.sources.filter((s) => s.id !== prunedSourceId);
      }
    }

    const currentEditors = Array.isArray(currentState?.editedBy) ? (currentState.editedBy as string[]) : [];
    const nextEditors = currentEditors.includes(actorId) ? currentEditors : [...currentEditors, actorId];

    const updated = await tx.roadmapCatalogState.update({
      where: { id: 'canonical' },
      data: {
        draftDataset: dataset as any,
        revision: { increment: 1 },
        status: 'DRAFT',
        reviewedBy: null,
        reviewNote: null,
        reviewedHash: null,
        editedBy: nextEditors,
      },
      select: { revision: true },
    });

    return { newCatalogRevision: updated.revision };
  }
  private async write<T>(expectedRevision:number,operation:(tx:any,state:any)=>Promise<T>):Promise<T>{
    if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new RoadmapError('INVALID_REVISION',400,'Invalid draft revision');
    try{return await this.prisma.$transaction(async tx=>{const state=await this.state(tx);if(state.revision!==expectedRevision)throw new RoadmapError('REVISION_CONFLICT',409,'Bản nháp đã thay đổi; giữ bản sửa và tải lại để đối chiếu');return operation(tx,state);},{isolationLevel:'Serializable',maxWait:10000,timeout:30000});}
    catch(error){if(error&&typeof error==='object'&&'code' in error&&['P2034','P2002'].includes(String(error.code)))throw new RoadmapError('REVISION_CONFLICT',409,'Bản nháp vừa thay đổi; tải lại để đối chiếu');throw error;}
  }
  private async resolvePublishedResource(selector:RoadmapPremiumResourceSelector,creatorId:string):Promise<{courseSlug:string}|null>{
    const version=await this.prisma.courseVersion.findUnique({where:{id:selector.courseVersionId},select:{id:true,status:true,creatorContent:true,sections:{select:{id:true,lessons:{select:{id:true}}}},course:{select:{slug:true,instructorId:true,status:true,discoveryStatus:true,servingStatus:true}}}});
    if(!version)throw new RoadmapError('COURSE_VERSION_NOT_FOUND',404,'CourseVersion not found');
    if(version.course.instructorId!==creatorId||version.status!=='PUBLISHED'||version.course.status!=='PUBLISHED'||version.course.discoveryStatus!=='VISIBLE'||version.course.servingStatus!=='AVAILABLE')return null;
    let selectorExists=false;
    if(selector.kind==='SECTION')selectorExists=version.sections.some(section=>section.id===selector.sectionVersionId);
    else if(selector.kind==='LESSON')selectorExists=version.sections.some(section=>section.lessons.some(lesson=>lesson.id===selector.lessonVersionId));
    else {const content=CreatorContentSnapshotSchema.safeParse(version.creatorContent);selectorExists=content.success&&content.data.resources.some(resource=>resource.key===selector.resourceKey);}
    if(!selectorExists)throw new RoadmapError('SOURCE_NOT_FOUND',404,'Source does not belong to the pinned CourseVersion');
    const eligibility=await checkCreatorMutationEligibility(creatorId,'CREATOR');
    if(!eligibility.allowed){if(eligibility.statusCode===503)throw new RoadmapError('CREATOR_ELIGIBILITY_UNAVAILABLE',503,eligibility.message);return null;}
    return {courseSlug:version.course.slug};
  }
  private async validatePremium(data:RoadmapDataset){for(const resource of data.resources)if(resource.access==='PREMIUM'){const option=await this.resolvePublishedResource(resource.premiumSelector,resource.creatorId);if(!option)throw new RoadmapError('INVALID_PREMIUM_RESOURCE',400,`Unavailable Course resource: ${resource.id}`);}}
  private async protectPublishedItemIds(tx:any,dataset:RoadmapDataset):Promise<void>{
    const published=await tx.roadmapCatalogState.findUnique({where:{id:'canonical'},select:{publishedDataset:true}});
    const publishedIds=new Set(((published?.publishedDataset as RoadmapDataset|null)?.items??[]).map(item=>item.id));
    const retainedIds=new Set(dataset.items.map(item=>item.id));
    const removed=[...publishedIds].filter(id=>!retainedIds.has(id));
    if(removed.length)throw new RoadmapError('STABLE_ITEM_ID',409,`Published Item identities must be retained: ${removed.slice(0,15).join(', ')}`);
  }
  async replaceDraft(actorId:string,raw:unknown,expectedRevision:number):Promise<RoadmapAdminState>{const dataset=this.parse(raw);await this.validatePremium(dataset);return this.write(expectedRevision,async(tx,state)=>{await this.protectPublishedItemIds(tx,dataset);return this.view(await tx.roadmapCatalogState.update({where:{id:'canonical'},data:{draftDataset:dataset as any,revision:{increment:1},status:'DRAFT',reviewedBy:null,reviewNote:null,reviewedHash:null,editedBy:[...new Set([...(state.editedBy as string[]),actorId])]},select:{revision:true,status:true,draftDataset:true,reviewedBy:true,reviewNote:true,reviewedHash:true,editedBy:true}}));});}
  async review(actorId:string,expectedRevision:number,note:string):Promise<RoadmapAdminState>{
    if(typeof note!=='string'||note.trim().length<5||note.length>2000)throw new RoadmapError('INVALID_REVIEW',400,'Review note must have 5–2000 characters');
    return this.write(expectedRevision,async(tx,state)=>{if((state.editedBy as string[]).includes(actorId))throw new RoadmapError('REVIEWER_IS_EDITOR',403,'Người chỉnh sửa không thể tự review');const dataset=this.parse(state.draftDataset);await this.validatePremium(dataset);return this.view(await tx.roadmapCatalogState.update({where:{id:'canonical'},data:{status:'REVIEW',reviewedBy:actorId,reviewNote:note.trim(),reviewedHash:roadmapDraftHash(dataset)},select:{revision:true,status:true,draftDataset:true,reviewedBy:true,reviewNote:true,reviewedHash:true,editedBy:true}}));});
  }
  async publish(actorId:string,expectedRevision:number):Promise<RoadmapAdminState>{const priorFingerprint=this.publishedFingerprint;const result=await this.write(expectedRevision,async(tx,state)=>{
    const dataset=this.parse(state.draftDataset);
    if(state.status==='PUBLISHED'&&state.reviewedHash===roadmapDraftHash(dataset))return this.view(state);
    if(state.status!=='REVIEW'||!state.reviewedBy||state.reviewedHash!==roadmapDraftHash(dataset)||(state.editedBy as string[]).includes(state.reviewedBy))throw new RoadmapError('REVIEW_REQUIRED',409,'Cần review độc lập đúng bản nháp trước khi publish');
    await this.validatePremium(dataset);
    await this.protectPublishedItemIds(tx,dataset);
    return this.view(await tx.roadmapCatalogState.update({where:{id:'canonical'},data:{status:'PUBLISHED',publishedDataset:dataset as any,publishedBy:actorId,publishedAt:new Date(),editedBy:[]},select:{revision:true,status:true,draftDataset:true,reviewedBy:true,reviewNote:true,reviewedHash:true,editedBy:true}}));
  });this.publishedFingerprint=null;this.publishedDatasetCache=null;this.publishedPublicCache=null;if(priorFingerprint)await cacheInvalidate(this.publicationCacheKey(priorFingerprint));return result;}
  async getInternalSnapshot():Promise<RoadmapCatalogSnapshot>{const snapshot=await this.loadPublishedSnapshot();return {dataset:snapshot.dataset};}
  async getAgentPublicSnapshot():Promise<AgentPublicRoadmapSnapshot>{
    // Only this read borrows the immutable public projection. Never return its reference.
    const dataset=await this.getPublicDataset(true);
    let fingerprint=this.agentFingerprints.get(dataset);
    if(!fingerprint){
      if(Buffer.byteLength(JSON.stringify(dataset),'utf8')>7_500_000){
        throw new RoadmapError('AGENT_SNAPSHOT_TOO_LARGE',503,'Danh mục lộ trình chưa khả dụng');
      }
      fingerprint=roadmapDraftHash(dataset);
      this.agentFingerprints.set(dataset,fingerprint);
    }
    return {dataset:structuredClone(dataset),fingerprint};
  }
  private async loadPublishedSnapshot():Promise<RoadmapCatalogSnapshot & {fingerprint:string}>{
    const metadata=await this.prisma.roadmapCatalogState.findUnique({where:{id:'canonical'},select:{revision:true,status:true,publishedAt:true}});
    if(!metadata){this.publishedFingerprint='missing';this.publishedDatasetCache={fingerprint:'missing',dataset:emptyRoadmapDataset()};this.publishedPublicCache=null;return {dataset:emptyRoadmapDataset(),fingerprint:'missing'};}
    const fingerprint=JSON.stringify([metadata.revision,metadata.status,metadata.publishedAt?.toISOString?.()??metadata.publishedAt??null]);
    this.publishedFingerprint=fingerprint;
    if(this.publishedDatasetCache?.fingerprint===fingerprint)return {dataset:structuredClone(this.publishedDatasetCache.dataset),fingerprint};
    this.publishedDatasetCache=null;
    this.publishedPublicCache=null;
    let load=this.publishedDatasetLoads.get(fingerprint);
    if(!load){
      load=(async()=>{
        const raw=await cacheGet(this.publicationCacheKey(fingerprint),async()=>{
          const state=await this.prisma.roadmapCatalogState.findUnique({where:{id:'canonical',
            revision:metadata.revision,status:metadata.status,publishedAt:metadata.publishedAt},select:{publishedDataset:true}});
          if(!state)throw new RoadmapError('CATALOG_CHANGED',409,'Danh mục đã thay đổi');
          return state.publishedDataset??emptyRoadmapDataset();
        },300);
        const dataset=this.parse(raw);
        if(this.publishedFingerprint===fingerprint)this.publishedDatasetCache={fingerprint,dataset};
        return dataset;
      })();
      this.publishedDatasetLoads.set(fingerprint,load);
      void load.finally(()=>{if(this.publishedDatasetLoads.get(fingerprint)===load)this.publishedDatasetLoads.delete(fingerprint);}).catch(()=>{});
    }
    return {dataset:structuredClone(await load),fingerprint};
  }
  private async getPublicDataset(borrow=false):Promise<RoadmapDataset>{
    const snapshot=await this.loadPublishedSnapshot();
    const fingerprint=snapshot.fingerprint;
    if(this.publishedPublicCache?.fingerprint===fingerprint)return borrow?this.publishedPublicCache.dataset:structuredClone(this.publishedPublicCache.dataset);
    const dataset=publicRoadmapDataset(snapshot.dataset);
    if(this.publishedFingerprint===fingerprint)this.publishedPublicCache={fingerprint,dataset};
    return borrow?dataset:structuredClone(dataset);
  }
  async listPublic(query:{kind?:string;q?:string}={}):Promise<RoadmapCatalogSnapshot>{const dataset=await this.getPublicDataset();const q=query.q?.trim().toLocaleLowerCase();return {dataset:{...dataset,roadmaps:dataset.roadmaps.filter(r=>(!query.kind||r.kind===query.kind)&&(!q||[r.title,r.description,r.slug].some(t=>t.toLocaleLowerCase().includes(q))))}};}
  async listPublicSummaries(query:{kind?:string;q?:string;page?:number;limit?:number;featured?:boolean}={}) {
    const dataset=await this.getPublicDataset();
    const q=query.q?.trim().toLocaleLowerCase();
    const filtered=dataset.roadmaps.filter(r=>(!query.kind||r.kind===query.kind)&&(!q||[r.title,r.description,r.slug].some(t=>t.toLocaleLowerCase().includes(q)))&&(query.featured===undefined||(query.featured?r.status==='SUPPORTED':r.status!=='SUPPORTED')));
    const page=Number.isSafeInteger(query.page)&&query.page!>0?query.page!:1;
    const limit=Number.isSafeInteger(query.limit)&&query.limit!>0?Math.min(query.limit!,100):24;
    const start=(page-1)*limit;
    const items=filtered.slice(start,start+limit).map(r=>({
      id:r.id,
      slug:r.slug,
      kind:r.kind,
      title:r.title,
      description:r.description,
      status:r.status,
      audience:r.scope?.audience??'',
      inScopePreview:(r.scope?.inScope??[]).slice(0,4),
      placementCount:r.placements.length,
      isFeatured:r.status==='SUPPORTED',
    }));
    return {
      items,
      total:filtered.length,
      page,
      limit,
      hasMore:start+items.length<filtered.length,
      counts:{
        total:dataset.roadmaps.length,
        role:dataset.roadmaps.filter(r=>r.kind==='ROLE_BASED').length,
        skill:dataset.roadmaps.filter(r=>r.kind==='SKILL_BASED').length,
      },
    };
  }
  async getPublic(slug:string):Promise<RoadmapDetailView|null>{const dataset=await this.getPublicDataset();const roadmap=dataset.roadmaps.find(r=>r.slug===slug);if(!roadmap)return null;const ids=new Set(roadmap.placements.map(p=>p.itemId));return {roadmap,items:dataset.items.filter(i=>ids.has(i.id))};}
  async getPublicItem(id:string):Promise<RoadmapItemView|null>{
    const dataset=await this.getPublicDataset();
    const item=dataset.items.find(i=>i.id===id);if(!item)return null;
    const mappings=dataset.itemResourceMappings.filter(m=>m.itemId===id&&m.status==='REVIEWED');
    const ids=new Set(mappings.map(m=>m.resourceId));
    const resources:RoadmapItemView['resources']=[];
    for(const resource of dataset.resources.filter(r=>ids.has(r.id)&&r.reviewStatus==='REVIEWED')) {
      if(resource.access==='FREE'){resources.push(resource);continue;}
      try {const resolved=await this.resolvePublishedResource(resource.premiumSelector,resource.creatorId);if(resolved)resources.push({...resource,courseSlug:resolved.courseSlug});}
      catch { /* Unavailable optional Course resource does not block free core. */ }
    }
    const available=new Set(resources.map(r=>r.id));
    const sourceIds=new Set([...item.content.sourceIds,...resources.map(r=>r.sourceId)]);
    return {item,resourceMappings:mappings.filter(m=>available.has(m.resourceId)),resources,sources:dataset.sources.filter(s=>sourceIds.has(s.id))};
  }
  /** Resolve only public presentation metadata for Creator paths; never return canonical Item bodies here. */
  async getPublicItemReference(id: string): Promise<{ title: string; href: string } | null> {
    const dataset = await this.getPublicDataset();
    const item = dataset.items.find((candidate) => candidate.id === id);
    if (!item) return null;
    const roadmap = dataset.roadmaps.find((candidate) => candidate.placements.some((placement) => placement.itemId === id));
    if (!roadmap) return null;
    return {
      title: item.title,
      href: `/roadmaps/${encodeURIComponent(roadmap.slug)}/items/${encodeURIComponent(id)}`,
    };
  }
  async listPublicItemReferences(): Promise<Array<{ id: string; title: string; href: string }>> {
    const dataset = await this.getPublicDataset();
    return dataset.items.flatMap((item) => {
      const roadmap = dataset.roadmaps.find((candidate) => candidate.placements.some((placement) => placement.itemId === item.id));
      return roadmap ? [{ id: item.id, title: item.title, href: `/roadmaps/${encodeURIComponent(roadmap.slug)}/items/${encodeURIComponent(item.id)}` }] : [];
    });
  }
}
