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
import { Select } from '@/components/ui/select';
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
  return (
    <section aria-label="Tiến độ Item" className="flex flex-col gap-4 border-t border-border/70 pt-8">
      <div className="flex flex-col gap-1.5">
        <h3 className="text-base font-bold tracking-tight text-foreground flex items-center gap-2">
          <span>Tiến độ học cá nhân của bạn</span>
        </h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Tự theo dõi tiến trình học của bạn. Trạng thái dùng chung giữa các roadmap; ghi chú được lưu an toàn riêng cho tài khoản của bạn.
        </p>
      </div>

      {learner.phase === 'guest' ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 text-xs">
          <p className="text-foreground/90 font-medium">Bạn đang xem với tư cách khách.</p>
          <Link
            className="inline-flex min-h-10 items-center font-bold text-primary underline underline-offset-4 hover:text-primary/80"
            href={withReturnIntent('/login', returnTo)}
          >
            Đăng nhập để lưu tiến độ và ghi chú cá nhân →
          </Link>
        </div>
      ) : learner.phase === 'loading' && !stored ? (
        <p role="status" className="text-xs text-muted-foreground">
          Đang tải tiến độ…
        </p>
      ) : !stored ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-border/80 bg-muted/20 p-4">
          <p className="text-xs text-muted-foreground">Chưa tải được tiến độ. Bạn vẫn có thể đọc toàn bộ nội dung.</p>
          <Button variant="outline" size="sm" onClick={() => void learner.refresh()}>
            Tải lại tiến độ
          </Button>
        </div>
      ) : (
        draft && (
          <div className="flex flex-col gap-4 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
            {placements.length > 1 && (
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-foreground" htmlFor={key + '-placement'}>
                <span>Vị trí trong roadmap</span>
                <Select
                  id={key + '-placement'}
                  value={placementId}
                  onChange={(e) => {
                    setPlacementId(e.target.value);
                    setDraft(learner.drafts.get(e.target.value) ?? null);
                  }}
                  className="min-h-10 rounded-xl border border-border/80 bg-background px-3 py-1.5 text-xs font-normal"
                >
                  {placements.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.context}
                    </option>
                  ))}
                </Select>
              </label>
            )}

            <div className="flex flex-col gap-2">
              <label htmlFor={key + '-status'} className="text-xs font-bold text-foreground">
                Trạng thái tiến độ:
              </label>
              {/* Status Radio Pills / Quick Selection */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'NOT_STARTED', label: 'Chưa học' },
                  { value: 'IN_PROGRESS', label: 'Đang học' },
                  { value: 'COMPLETED', label: 'Đã hoàn thành' },
                ].map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    disabled={learner.busy || Boolean(learner.pendingEdit)}
                    onClick={() => change({ status: s.value as RoadmapProgressStatus, dirtyStatus: true })}
                    className={`flex items-center justify-center rounded-xl border py-2 px-1 text-xs font-semibold transition-all ${
                      draft.status === s.value
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border/80 bg-background/80 text-foreground hover:bg-muted/40'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-xs text-foreground select-none">
              <input
                type="checkbox"
                className="size-4 accent-primary rounded"
                checked={draft.skipped}
                disabled={learner.busy || Boolean(learner.pendingEdit)}
                onChange={(e) => change({ skipped: e.target.checked, dirtySkip: true })}
              />
              <span className="font-medium">Bỏ qua chủ đề này trong lộ trình hiện tại</span>
            </label>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-bold text-foreground" htmlFor={key + '-note'}>
                Ghi chú cá nhân
              </label>
              <Textarea
                id={key + '-note'}
                value={draft.note}
                maxLength={5000}
                placeholder="Ghi lại kiến thức cốt lõi, thắc mắc cần tra cứu hoặc link bài tập của bạn..."
                disabled={learner.busy || Boolean(learner.pendingEdit)}
                onChange={(e) => change({ note: e.target.value, dirtyNote: true })}
                aria-describedby={key + '-note-help'}
                rows={3}
                className="rounded-xl text-xs resize-none"
              />
              <p id={key + '-note-help'} className="text-[11px] text-muted-foreground">
                Chỉ tài khoản của bạn đọc được · {draft.note.length}/5000 ký tự
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => void save()}
                loading={learner.busy}
                disabled={Boolean(learner.pendingEdit) || learner.phase !== 'ready'}
                className="shadow-2xs font-semibold"
              >
                Lưu tiến độ
              </Button>
              {(draft.dirtyStatus || draft.dirtySkip || draft.dirtyNote) && (
                <span className="text-xs text-amber-800 font-medium animate-pulse">Có thay đổi chưa lưu</span>
              )}
            </div>

            <LearnerRecovery
              onSaved={saved}
              onDiscard={(edit) => {
                clearDraftFields(edit);
                setMessage('Đã dùng bản đã lưu');
              }}
            />

            {(learner.pendingEdit || learner.conflict) && (
              <details className="text-xs rounded-xl border border-amber-300 bg-amber-50/50 p-3">
                <summary className="cursor-pointer font-bold text-amber-900">So sánh với bản đã lưu</summary>
                <p className="mt-2 text-foreground">
                  Trạng thái: {progressLabels[stored.statuses[itemId] ?? 'NOT_STARTED']}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-foreground">
                  Ghi chú: {stored.notes[placementId] || 'Chưa có ghi chú'}
                </p>
              </details>
            )}
          </div>
        )
      )}

      {(message || learner.message) && (
        <p role="status" aria-label="Tiến độ Item" className="text-xs font-semibold text-primary">
          {message || learner.message}
        </p>
      )}
    </section>
  );
}
