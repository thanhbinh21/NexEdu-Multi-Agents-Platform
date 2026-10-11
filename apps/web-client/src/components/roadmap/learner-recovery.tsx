'use client';
import { Button } from '@/components/ui/button';
import { useRequiredLearner } from './roadmap-learner-provider';
import type { RoadmapProgressEdit } from './use-roadmap-learner';
export function LearnerRecovery({onSaved,onDiscard,discardLabel="Dùng bản đã lưu"}:{onSaved?:(edit:RoadmapProgressEdit)=>void;onDiscard?:(edit:RoadmapProgressEdit|null)=>void;discardLabel?:string}){
 const learner=useRequiredLearner();
 if(!learner.pendingEdit&&!learner.conflict)return null;
 return <section role="region" aria-label="Khôi phục tiến độ" className="flex flex-col gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
 <h3 className="font-semibold">Thay đổi của bạn đang được giữ</h3>
 <p className="text-sm leading-relaxed">{learner.message||'Tiến độ đã đổi ở tab khác. Tải bản mới nhất để so sánh trước khi lưu.'}</p>
 <p className="text-sm text-muted-foreground">Tải lại tiến độ giữ nguyên nội dung đang sửa. Lưu lại chỉ áp dụng các trường bạn đã thay đổi.</p>
 <div className="flex flex-wrap gap-2">
 <Button type="button" variant="outline" disabled={learner.busy} onClick={()=>void learner.refresh()}>Tải bản mới nhất</Button>
 {learner.pendingEdit&&<Button type="button" disabled={learner.busy} onClick={async()=>{const edit=learner.pendingEdit;if(edit&&await learner.retry())onSaved?.(edit);}}>Lưu lại thay đổi của tôi</Button>}
 <Button type="button" variant="ghost" disabled={learner.busy} onClick={async()=>{const edit=learner.pendingEdit;if(await learner.refresh()){learner.discard();onDiscard?.(edit);}}}>{discardLabel}</Button>
 </div></section>;
}
