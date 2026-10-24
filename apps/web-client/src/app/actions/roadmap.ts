'use server';
import { callApi } from '@/lib/server/api-client';
import { validateRoadmapDataset, type RoadmapDataset, type RoadmapAdminState, type RoadmapCatalogSnapshot, type RoadmapDetailView, type RoadmapItemView, type RoadmapProgressView, type RoadmapProgressStatus, type RoadmapProgressHistory } from '@lms/types';
import { restoreSessionAction } from './auth';
export async function getRoadmapCatalog(){return callApi<RoadmapCatalogSnapshot>('/course/api/public/roadmaps');}
export async function getRoadmap(slug:string){return callApi<RoadmapDetailView>(`/course/api/public/roadmaps/${encodeURIComponent(slug)}`);}
export async function getRoadmapItem(id:string){return callApi<RoadmapItemView>(`/course/api/public/roadmap-items/${encodeURIComponent(id)}`);}
export async function saveRoadmapProgress(id:string,input:{expectedRevision:number;itemId?:string;status?:RoadmapProgressStatus;cursorItemId?:string|null;choices?:Record<string,string>}){return callApi<RoadmapProgressView>(`/learning/api/roadmap-progress/${encodeURIComponent(id)}`,{method:'PUT',body:JSON.stringify(input)},true);}
export async function getRoadmapProgressHistory(){return callApi<RoadmapProgressHistory>('/learning/api/roadmap-progress',undefined,true);}
export async function getRoadmapAdminState(expectedUserId?:string){return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/state',{},true,undefined,expectedUserId);}
async function actor(){const session=await restoreSessionAction();return session.success&&session.user?.role==='ADMIN'?session.user.id:null;}
export async function saveRoadmapDraft(dataset:RoadmapDataset,expectedRevision:number){const id=await actor();if(!id)return {success:false,code:403,message:'Admin session required',data:null,trace_id:''};const errors=validateRoadmapDataset(dataset);if(errors.length)return {success:false,code:400,message:errors.join('; '),data:null,trace_id:''};return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/draft',{method:'PUT',body:JSON.stringify({dataset,expectedRevision})},true,undefined,id);}
export async function reviewRoadmapDraft(expectedRevision:number,note:string){const id=await actor();if(!id)return {success:false,code:403,message:'Admin session required',data:null,trace_id:''};return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/review',{method:'POST',body:JSON.stringify({expectedRevision,note})},true,undefined,id);}
export async function publishRoadmapDraft(expectedRevision:number){const id=await actor();if(!id)return {success:false,code:403,message:'Admin session required',data:null,trace_id:''};return callApi<RoadmapAdminState>('/course/api/admin/roadmaps/publish',{method:'POST',body:JSON.stringify({expectedRevision})},true,undefined,id);}
