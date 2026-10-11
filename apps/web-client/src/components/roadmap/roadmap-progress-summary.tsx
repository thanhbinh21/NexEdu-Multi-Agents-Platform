'use client';
import Link from 'next/link';
import { roadmapProgressSummary,roadmapNextItem,type Roadmap } from '@lms/types';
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
 const summary=roadmapProgressSummary(roadmap,progress.statuses,choices);
 const next=roadmapNextItem(roadmap,progress.statuses,choices,null,progress.skippedPlacementIds);
 return <section role="region" aria-label="Tiến độ roadmap" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 md:p-5">
 <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-h3">Tiến độ roadmap</h2>{summary.percent!==null&&<span className="font-semibold tabular-nums">{summary.percent}% cốt lõi</span>}</div>
 <p className="text-sm">{summary.requiredTotal?summary.requiredCompleted+' / '+summary.requiredTotal+' chủ đề cốt lõi đã hoàn thành':'Chưa đặt mục tiêu cốt lõi'}</p>
 {summary.percent!==null&&<progress className="h-2 w-full accent-primary" max={100} value={summary.percent} aria-label="Hoàn thành chủ đề cốt lõi"/>}
 {summary.unresolvedRequiredChoices.length>0&&<p className="text-sm text-warning-foreground">Chưa chọn hướng học bắt buộc. Chọn nhánh để tính đủ tiến độ; bạn vẫn đọc được mọi chủ đề.</p>}
 <p className="text-sm text-muted-foreground">Khuyến nghị: {summary.recommendedCompleted}/{summary.recommendedTotal} · Tùy chọn: {summary.optionalCompleted}/{summary.optionalTotal}. Bỏ qua không tính hoàn thành.</p>
 <div className="flex flex-wrap gap-2">{progress.cursorItemId&&<Button variant="outline" onClick={()=>onOpen(progress.cursorItemId!)}>Quay lại vị trí đã lưu</Button>}{next&&<Button variant="outline" onClick={()=>onOpen(next)}>Chủ đề gợi ý tiếp theo</Button>}<Button asChild variant="ghost"><Link href="/#roadmap-continue">Lịch sử học roadmap</Link></Button></div>
 {showRecovery&&<LearnerRecovery onSaved={clearRecoveredDrafts} onDiscard={clearRecoveredDrafts} discardLabel={learner.pendingEdit ? "Dùng bản đã lưu" : "Bỏ thay đổi chưa lưu của roadmap"}/>}
 </section>;
}
