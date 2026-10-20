import type { CreatorEligibilityDto, InstructorRequestDto } from '@/app/actions/instructor/types';

const HANDOFF_TTL_MS = 15_000;

export interface CreatorApplicationSnapshot {
  request: InstructorRequestDto | null;
  eligibility: CreatorEligibilityDto;
}

export interface CreatorApplicationSnapshotHandoff {
  userId: string;
  token: number;
  snapshot: CreatorApplicationSnapshot;
}

type HandoffEntry = CreatorApplicationSnapshotHandoff & { expiresAt: number };
type CreatorApplicationSnapshotGlobal = typeof globalThis & {
  __nexeduCreatorApplicationSnapshot?: HandoffEntry;
  __nexeduCreatorApplicationSnapshotNextToken?: number;
};

const snapshotGlobal = globalThis as CreatorApplicationSnapshotGlobal;

export function cacheCreatorApplicationSnapshot(userId: string, snapshot: CreatorApplicationSnapshot): void {
  const token = (snapshotGlobal.__nexeduCreatorApplicationSnapshotNextToken ?? 0) + 1;
  snapshotGlobal.__nexeduCreatorApplicationSnapshotNextToken = token;
  snapshotGlobal.__nexeduCreatorApplicationSnapshot = {
    userId,
    token,
    snapshot,
    expiresAt: Date.now() + HANDOFF_TTL_MS,
  };
}

export function peekCreatorApplicationSnapshot(userId: string): CreatorApplicationSnapshotHandoff | null {
  const handoffEntry = snapshotGlobal.__nexeduCreatorApplicationSnapshot;
  if (!handoffEntry) return null;
  if (handoffEntry.expiresAt <= Date.now()) {
    delete snapshotGlobal.__nexeduCreatorApplicationSnapshot;
    return null;
  }
  return handoffEntry.userId === userId ? handoffEntry : null;
}

export function consumeCreatorApplicationSnapshot(userId: string, token: number): boolean {
  const handoff = peekCreatorApplicationSnapshot(userId);
  if (!handoff || handoff.token !== token) return false;
  delete snapshotGlobal.__nexeduCreatorApplicationSnapshot;
  return true;
}
