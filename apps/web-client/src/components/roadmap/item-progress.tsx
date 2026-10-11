'use client';
import { useId, useState } from 'react';
import Link from 'next/link';
import type { Roadmap, RoadmapProgressStatus, RoadmapProgressUpdate } from '@lms/types';
import { clearSavedDraftFields, hasDirtyRoadmapDrafts } from './roadmap-draft-state';
import type { RoadmapProgressEdit } from './use-roadmap-learner';
import { withReturnIntent } from '@/lib/return-intent';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LearnerRecovery } from './learner-recovery';
import { progressLabels, RoadmapLearnerProvider, useLearnerContext, useRequiredLearner, type ItemDraft } from './roadmap-learner-provider';
export function ItemProgress({roadmap,itemId,returnTo}:{roadmap:Roadmap;itemId:string;returnTo:string}){
 const parent=useLearnerContext();
 return parent?<ItemProgressContent key={parent.sessionKey+':'+itemId} roadmap={roadmap} itemId={itemId} returnTo={returnTo}/>:<RoadmapLearnerProvider roadmapId={roadmap.id}><ItemProgressScope roadmap={roadmap} itemId={itemId} returnTo={returnTo}/></RoadmapLearnerProvider>;
}
function ItemProgressScope(props:{roadmap:Roadmap;itemId:string;returnTo:string}){
 const learner=useRequiredLearner();return <ItemProgressContent key={learner.sessionKey+':'+props.itemId} {...props}/>;
}
function ItemProgressContent({roadmap,itemId,returnTo}:{roadmap:Roadmap;itemId:string;returnTo:string}){
 const learner=useRequiredLearner();
 const placements=roadmap.placements.filter(p=>p.itemId===itemId);
 const [placementId,setPlacementId]=useState(placements[0]?.id??'');
 const key=useId();
 const [localDraft,setDraft]=useState<ItemDraft|null>(()=>learner.drafts.get(placementId)??null);
 const [message,setMessage]=useState('');
 const stored=learner.progress;
 const initialize=()=>({status:stored?.statuses[itemId]??'NOT_STARTED' as RoadmapProgressStatus,note:stored?.notes[placementId]??'',skipped:stored?.skippedPlacementIds.includes(placementId)??false,dirtyStatus:false,dirtyNote:false,dirtySkip:false});
 const draft=stored?{...initialize(),...(localDraft?.dirtyStatus?{status:localDraft.status,dirtyStatus:true}:{}),...(localDraft?.dirtyNote?{note:localDraft.note,dirtyNote:true}:{}),...(localDraft?.dirtySkip?{skipped:localDraft.skipped,dirtySkip:true}:{})}:localDraft;
 const change=(patch:Partial<ItemDraft>)=>{
  const next={...(draft??initialize()),...patch};setDraft(next);learner.drafts.set(placementId,next);
  learner.markDirty([...learner.drafts.values()].some(d=>d.dirtyStatus||d.dirtyNote||d.dirtySkip));setMessage('');
 };
 const clearDraftFields=(edit:RoadmapProgressEdit|null)=>{
  clearSavedDraftFields(learner.drafts,edit,new Map(roadmap.placements.map(p=>[p.id,p.itemId])),placementId);
  setDraft(learner.drafts.get(placementId)??null);
  learner.markDirty(hasDirtyRoadmapDrafts(learner.drafts.values()));
 };
 const saved=(edit:RoadmapProgressEdit)=>{clearDraftFields(edit);setMessage('Đã lưu tiến độ');};
 async function save(){
  if(!draft)return;
  const edit:Omit<RoadmapProgressUpdate,'expectedRevision'>={cursorItemId:itemId};
  if(draft.dirtyStatus){edit.itemId=itemId;edit.status=draft.status;}
  if(draft.dirtyNote||draft.dirtySkip){edit.placementId=placementId;if(draft.dirtyNote)edit.note=draft.note;if(draft.dirtySkip)edit.skipped=draft.skipped;}
  if(await learner.save(edit))saved(edit);
 }
 return <section aria-label="Tiến độ Item" className="flex flex-col gap-4 border-t border-border pt-6">
 <div className="flex flex-col gap-2"><h2 className="text-h2">Tiến độ của bạn</h2><p className="text-sm leading-relaxed text-muted-foreground">Tự theo dõi việc học. Trạng thái dùng chung giữa các roadmap; bỏ qua và ghi chú chỉ thuộc vị trí này. Tiến độ không chứng minh mức độ thành thạo.</p></div>
 {learner.phase==='guest'?<Link className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4" href={withReturnIntent('/login',returnTo)}>Đăng nhập để lưu tiến độ</Link>:learner.phase==='loading'&&!stored?<p role="status">Đang tải tiến độ…</p>:!stored?<div className="flex flex-col items-start gap-3"><p className="text-sm">Chưa tải được tiến độ. Bạn vẫn có thể đọc nội dung.</p><Button variant="outline" onClick={()=>void learner.refresh()}>Tải lại tiến độ</Button></div>:draft&&<>
 {placements.length>1&&<label className="flex flex-col gap-2" htmlFor={key+'-placement'}>Vị trí trong roadmap<select id={key+'-placement'} value={placementId} onChange={e=>{setPlacementId(e.target.value);setDraft(learner.drafts.get(e.target.value)??null);}} className="min-h-11 rounded-lg border border-border bg-background p-2">{placements.map(p=><option key={p.id} value={p.id}>{p.context}</option>)}</select></label>}
 <div className="flex flex-col gap-2"><label htmlFor={key+'-status'} className="font-medium">Tiến độ học</label><select id={key+'-status'} className="min-h-11 w-full rounded-lg border border-border bg-background p-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={draft.status} disabled={learner.busy||!!learner.pendingEdit} onChange={e=>change({status:e.target.value as RoadmapProgressStatus,dirtyStatus:true})}>{Object.entries(progressLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
 <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={draft.skipped} disabled={learner.busy||!!learner.pendingEdit} onChange={e=>change({skipped:e.target.checked,dirtySkip:true})}/>Bỏ qua trong roadmap này</label>
 <p className="text-sm text-muted-foreground">Bỏ qua loại chủ đề khỏi gợi ý tiếp theo; không tính là hoàn thành kiến thức cốt lõi.</p>
 <div className="flex flex-col gap-2"><label className="font-medium" htmlFor={key+'-note'}>Ghi chú riêng</label><Textarea id={key+'-note'} value={draft.note} maxLength={5000} disabled={learner.busy||!!learner.pendingEdit} onChange={e=>change({note:e.target.value,dirtyNote:true})} aria-describedby={key+'-note-help'} rows={4}/><p id={key+'-note-help'} className="text-xs text-muted-foreground">Chỉ tài khoản của bạn đọc được · {draft.note.length}/5000 ký tự</p></div>
 <div className="flex flex-wrap items-center gap-3"><Button type="button" onClick={()=>void save()} loading={learner.busy} disabled={!!learner.pendingEdit||learner.phase!=='ready'}>Lưu tiến độ</Button>{(draft.dirtyStatus||draft.dirtySkip||draft.dirtyNote)&&<span className="text-sm text-muted-foreground">Có thay đổi chưa lưu</span>}</div>
 <LearnerRecovery onSaved={saved} onDiscard={edit=>{clearDraftFields(edit);setMessage('Đã dùng bản đã lưu');}}/>
 {(learner.pendingEdit||learner.conflict)&&<details className="text-sm"><summary className="cursor-pointer font-medium">So sánh với bản đã lưu</summary><p className="mt-3">Trạng thái: {progressLabels[stored.statuses[itemId]??'NOT_STARTED']}</p><p className="mt-2 whitespace-pre-wrap break-words">Ghi chú: {stored.notes[placementId]||'Chưa có ghi chú'}</p></details>}
 </>}
 <p role="status" aria-label="Tiến độ Item" className="text-sm">{message||learner.message}</p>
 </section>;
}
