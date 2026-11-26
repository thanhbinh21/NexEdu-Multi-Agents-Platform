export const RESEARCH_TASK_UPDATED_EVENT = 'nexedu:research-task-updated';

const STORAGE_KEY = 'nexedu.research.backgroundHint.v1';

const ACTIVE_STATUSES = new Set(['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING']);

export interface ResearchBackgroundHint {
  actorId: string;
  taskId: string;
  status: string;
  dismissedTerminalId?: string;
  updatedAt: number;
}

export interface ResearchTaskUpdatedDetail {
  taskId: string;
  status: string;
  actorId?: string;
}

function isValidHint(raw: unknown): raw is ResearchBackgroundHint {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.actorId === 'string' &&
    obj.actorId.length > 0 &&
    typeof obj.taskId === 'string' &&
    obj.taskId.length > 0 &&
    typeof obj.status === 'string' &&
    obj.status.length > 0 &&
    typeof obj.updatedAt === 'number' &&
    Number.isFinite(obj.updatedAt) &&
    (obj.dismissedTerminalId === undefined || typeof obj.dismissedTerminalId === 'string')
  );
}

export function isActiveResearchStatus(status: string): boolean {
  return ACTIVE_STATUSES.has(status);
}

export function readResearchHint(actorId: string): ResearchBackgroundHint | null {
  if (typeof window === 'undefined' || !actorId) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidHint(parsed) || parsed.actorId !== actorId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeResearchHint(hint: ResearchBackgroundHint): void {
  if (typeof window === 'undefined' || !hint.actorId) return;
  try {
    const safeHint: ResearchBackgroundHint = {
      actorId: hint.actorId,
      taskId: hint.taskId,
      status: hint.status,
      updatedAt: hint.updatedAt,
      ...(hint.dismissedTerminalId ? { dismissedTerminalId: hint.dismissedTerminalId } : {}),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safeHint));
  } catch {
    // Ignore storage quota/privacy-mode errors cleanly.
  }
}

export function dismissTerminalTask(actorId: string, taskId: string): void {
  if (!actorId || !taskId) return;
  const prev = readResearchHint(actorId);
  writeResearchHint({
    actorId,
    taskId: prev?.taskId ?? taskId,
    status: prev?.status ?? 'COMPLETED',
    dismissedTerminalId: taskId,
    updatedAt: Date.now(),
  });
}

export function clearDismissedIfActive(actorId: string, taskId: string): void {
  if (!actorId || !taskId) return;
  const prev = readResearchHint(actorId);
  if (!prev || prev.dismissedTerminalId !== taskId) return;
  writeResearchHint({
    actorId,
    taskId,
    status: prev.status,
    updatedAt: Date.now(),
  });
}

export function emitResearchTaskUpdate(detail: {
  taskId: string;
  status: string;
  actorId?: string | null;
}): void {
  if (typeof window === 'undefined' || !detail.taskId) return;
  if (detail.actorId) {
    const prev = readResearchHint(detail.actorId);
    const active = isActiveResearchStatus(detail.status);
    const keepDismissed =
      !active && prev?.dismissedTerminalId === detail.taskId ? prev.dismissedTerminalId : undefined;
    writeResearchHint({
      actorId: detail.actorId,
      taskId: detail.taskId,
      status: detail.status,
      ...(keepDismissed ? { dismissedTerminalId: keepDismissed } : {}),
      updatedAt: Date.now(),
    });
  }
  const eventDetail: ResearchTaskUpdatedDetail = {
    taskId: detail.taskId,
    status: detail.status,
    ...(detail.actorId ? { actorId: detail.actorId } : {}),
  };
  window.dispatchEvent(new CustomEvent<ResearchTaskUpdatedDetail>(RESEARCH_TASK_UPDATED_EVENT, { detail: eventDetail }));
}
