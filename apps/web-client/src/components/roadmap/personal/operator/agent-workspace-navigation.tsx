'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function AgentWorkspaceNavigation({ mode, onBeforeSwitch }: { mode: 'COMPANION' | 'OPERATOR'; onBeforeSwitch: () => Promise<boolean> }) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);
  async function switchMode(next: 'COMPANION' | 'OPERATOR') {
    if (next === mode || switching) return;
    setSwitching(true);
    try { if (await onBeforeSwitch()) router.push(`/my-roadmaps/operator?mode=${next}`); }
    finally { setSwitching(false); }
  }
  return <nav aria-label="Chế độ Trợ lý AI" className="grid grid-cols-2 gap-2 rounded-2xl border border-border/60 bg-muted/20 p-1.5 sm:max-w-md">
    <Button type="button" variant="ghost" disabled={switching || mode === 'COMPANION'} aria-current={mode === 'COMPANION' ? 'page' : undefined}
      onClick={() => void switchMode('COMPANION')} className={cn('rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition-colors',
        mode === 'COMPANION' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:bg-background/70 hover:text-foreground')}>
      Hỏi đáp
    </Button>
    <Button type="button" variant="ghost" disabled={switching || mode === 'OPERATOR'} aria-current={mode === 'OPERATOR' ? 'page' : undefined}
      onClick={() => void switchMode('OPERATOR')} className={cn('rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition-colors',
        mode === 'OPERATOR' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:bg-background/70 hover:text-foreground')}>
      Lập lộ trình
    </Button>
  </nav>;
}
