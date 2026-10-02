'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Target, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { withReturnIntent } from '@/lib/return-intent';

export const GUEST_GOAL_DRAFT_KEY = 'nexedu.guest-goal-draft.v1';

export function GuestGoalPrompt({ triggerLabel = 'Nói mục tiêu của bạn' }: { triggerLabel?: string }) {
  const router = useRouter();
  const outcomeFieldId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [outcome, setOutcome] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dialog.close();
    };
    dialog.addEventListener('keydown', closeOnEscape);
    return () => dialog.removeEventListener('keydown', closeOnEscape);
  }, []);

  const continueToAuth = () => {
    const value = outcome.trim();
    if (value.length < 3) return;
    sessionStorage.setItem(GUEST_GOAL_DRAFT_KEY, JSON.stringify({ targetOutcome: value }));
    dialogRef.current?.close();
    router.push(withReturnIntent('/login', '/dashboard?resume=goal'));
  };

  return (
    <>
      <Button type="button" size="lg" className="gap-2 rounded-xl font-semibold shadow-lg shadow-primary/20" onClick={() => dialogRef.current?.showModal()}>
        <Target className="size-4" />{triggerLabel}<ArrowRight className="size-4" />
      </Button>
      <dialog ref={dialogRef} className="m-auto w-[min(92vw,34rem)] rounded-3xl border border-white/70 bg-background p-0 text-foreground shadow-2xl backdrop:bg-slate-950/40">
        <div className="space-y-5 p-6 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div><p className="text-sm font-bold uppercase tracking-wide text-primary">Bắt đầu từ outcome</p><h2 className="mt-2 text-2xl font-bold tracking-tight">Bạn muốn học hoặc làm được gì?</h2></div>
            <Button type="button" variant="ghost" size="icon" aria-label="Đóng" onClick={() => dialogRef.current?.close()}><X className="size-5" /></Button>
          </div>
          <label htmlFor={outcomeFieldId} className="space-y-2 text-sm font-semibold">
            <span>Mục tiêu ngắn của bạn</span>
            <textarea id={outcomeFieldId} value={outcome} onChange={(event) => setOutcome(event.target.value)} maxLength={2000} autoFocus placeholder="Ví dụ: Tôi muốn xây một API Node.js có thể retry an toàn." className="min-h-32 w-full rounded-2xl border border-border/70 bg-white/80 p-3 text-sm font-normal leading-6 outline-none focus:ring-2 focus:ring-primary/30" />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">Bạn có thể viết trước. Sau khi đăng nhập, NexEdu sẽ khôi phục nguyên văn để bạn chọn goal và nội dung phù hợp trước khi lưu.</p>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" className="rounded-xl" onClick={() => dialogRef.current?.close()}>Để sau</Button><Button type="button" className="rounded-xl" disabled={outcome.trim().length < 3} onClick={continueToAuth}>Tiếp tục đăng nhập</Button></div>
        </div>
      </dialog>
    </>
  );
}
