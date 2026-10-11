'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAppSelector } from '@/lib/redux/hooks';
import { createRoadmapDraftOwner, type RoadmapDraftOwner } from './roadmap-draft-state';

const DraftOwnerContext = createContext<RoadmapDraftOwner | null>(null);

export function RoadmapDraftProvider({ children }: { children: ReactNode }) {
  const actorId = useAppSelector((state) => state.auth.user?.id ?? null);
  return <RoadmapDraftScope actorId={actorId}>{children}</RoadmapDraftScope>;
}

function RoadmapDraftScope({ actorId, children }: { actorId: string | null; children: ReactNode }) {
  const [owner, setOwner] = useState(() => createRoadmapDraftOwner(actorId));
  // Reset private data before rendering descendants, without remounting the page or cancelling login navigation.
  if (owner.actorId !== actorId) setOwner(createRoadmapDraftOwner(actorId));

  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (!owner.hasDirtyDrafts()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [owner]);

  return <DraftOwnerContext.Provider value={owner}>{children}</DraftOwnerContext.Provider>;
}

export function useRoadmapDraftOwner(): RoadmapDraftOwner {
  const owner = useContext(DraftOwnerContext);
  if (!owner) throw new Error('RoadmapDraftProvider required');
  return owner;
}
