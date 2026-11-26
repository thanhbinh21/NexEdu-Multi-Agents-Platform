 'use client';
import { roadmapNextItem, type Roadmap } from '@lms/types';
import { Button } from '@/components/ui/button';
import { useRequiredLearner } from './roadmap-learner-provider';
import { LearnerRecovery } from './learner-recovery';
import { clearSavedDraftFields, hasDirtyRoadmapDrafts } from './roadmap-draft-state';
import type { RoadmapProgressEdit } from './learner-state';
export function RoadmapProgressSummary({roadmap,choices,onOpen,showRecovery=true}:{roadmap:Roadmap;choices:Record<string,string>;onOpen:(id:string)=>void;showRecovery?:boolean}){
 const learner=useRequiredLearner();const progress=learner.progress;
 if(!progress)return null;
 const clearRecoveredDrafts=(edit:RoadmapProgressEdit|null)=>{
  const placementIds=new Map(roadmap.placements.map(p=>[p.id,p.itemId]));
  if(edit)clearSavedDraftFields(learner.drafts,edit,placementIds,'');
  else for(const placementId of learner.drafts.keys())clearSavedDraftFields(learner.drafts,null,placementIds,placementId);
  learner.markDirty(hasDirtyRoadmapDrafts(learner.drafts));
 };
 const next=roadmapNextItem(roadmap,progress.statuses,choices,null,progress.skippedPlacementIds);
 if(!progress.cursorItemId && !next && !learner.pendingEdit && !learner.conflict)return null;
 return <section role="region" aria-label="Vị trí đọc lộ trình" className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-white/75 p-4">
 <div className="space-y-0.5">
  <h2 className="text-sm font-bold text-foreground">Vị trí đọc gần nhất</h2>
  <p className="text-xs text-muted-foreground">Tự do chọn bất kỳ chủ đề nào trong sơ đồ hoặc tiếp tục từ vị trí đã lưu.</p>
 </div>
 <div className="flex flex-wrap gap-2">
  {progress.cursorItemId&&<Button size="sm" onClick={()=>onOpen(progress.cursorItemId!)}>Quay lại vị trí đã lưu</Button>}
  {next&&next!==progress.cursorItemId&&<Button variant="outline" size="sm" onClick={()=>onOpen(next)}>Gợi ý chủ đề tiếp theo</Button>}
 </div>
 {showRecovery&&<div className="w-full"><LearnerRecovery onSaved={clearRecoveredDrafts} onDiscard={clearRecoveredDrafts} discardLabel={learner.pendingEdit ? "Dùng bản đã lưu" : "Bỏ thay đổi chưa lưu của roadmap"}/></div>}
 </section>;
}
