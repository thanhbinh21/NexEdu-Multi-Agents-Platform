import { z } from 'zod';

const recoveryId = z.string().uuid();
const companionRecoveryLocatorSchema = z.object({
  version: z.literal(1), originTurnId: recoveryId,
  childTaskId: recoveryId.optional(), nativeCloneTurnId: recoveryId.optional(),
  operationId: recoveryId.optional(), proposalId: recoveryId.optional(), commandId: recoveryId.optional(),
  receiptKey: z.string().min(1).max(200).regex(/^[a-zA-Z0-9:._-]+$/u).optional(),
}).strict();
export type CompanionRecoveryLocator = z.infer<typeof companionRecoveryLocatorSchema>;

export function readCompanionRecoveryLocator(journal: unknown): CompanionRecoveryLocator | undefined {
  if (!journal || typeof journal !== 'object' || Array.isArray(journal)) return undefined;
  const parsed = companionRecoveryLocatorSchema.safeParse((journal as Record<string, unknown>).recoveryLocator);
  return parsed.success ? parsed.data : undefined;
}

export function attachCompanionRecoveryLocator<T extends object>(journal: T,
  locator: CompanionRecoveryLocator): T & { recoveryLocator: CompanionRecoveryLocator } {
  const parsed = companionRecoveryLocatorSchema.parse(locator);
  const existing = readCompanionRecoveryLocator(journal);
  if ('recoveryLocator' in journal && !existing) throw new TypeError('Invalid recovery locator');
  if (existing && Object.entries(existing).some(([key, value]) =>
    parsed[key as keyof CompanionRecoveryLocator] !== undefined && parsed[key as keyof CompanionRecoveryLocator] !== value)) {
    throw new TypeError('Recovery locator cannot be replaced');
  }
  return { ...journal, recoveryLocator: { ...existing, ...parsed } };
}

export type CompanionReadDispatchCertainty = 'NOT_SENT' | 'SENT' | 'UNKNOWN';
export type CompanionReadPhase = 'DECIDE' | 'INITIAL_ADVANCED' | 'REFINE' | 'SYNTHESIZE';

export type CompanionReadBudgetRequestV2 = {
  phase: CompanionReadPhase;
  requestId: string;
  inputHash: string;
  dispatchCertainty: CompanionReadDispatchCertainty;
  attemptIds: string[];
  reservedUsdMicros: string;
  actualUsdMicros: string;
  inputTokens: number;
  outputTokens: number;
};

export type CompanionReadBudgetJournalV2 = {
  recoveryLocator?: CompanionRecoveryLocator;
  version: 2;
  requestId: string;
  phase: CompanionReadDispatchCertainty;
  activePhase: CompanionReadPhase;
  requests: CompanionReadBudgetRequestV2[];
  totals: {
    attemptIds: string[];
    reservedUsdMicros: string;
    actualUsdMicros: string;
    inputTokens: number;
    outputTokens: number;
  };
  providerMode: string;
};

export type CompanionReadUsageProjection = {
  attemptIds: string[];
  reservedUsdMicros: string;
  actualUsdMicros: string;
  generateDispatchState: CompanionReadDispatchCertainty;
  dispatchCertainty?: CompanionReadDispatchCertainty;
  generateOutcomeUnknown?: true;
};

export function companionReadRequestCertainty(projection: CompanionReadUsageProjection): CompanionReadDispatchCertainty {
  // An HTTP response can prove the send while generation and its usage remain unresolved.
  return projection.generateOutcomeUnknown ? 'UNKNOWN' : projection.dispatchCertainty ?? projection.generateDispatchState;
}

function isDispatchCertainty(value: unknown): value is CompanionReadDispatchCertainty {
  return value === 'NOT_SENT' || value === 'SENT' || value === 'UNKNOWN';
}

function isMicros(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d*)$/u.test(value);
}

function mergeMicros(local: string, projected: unknown): string {
  if (!isMicros(projected)) return local;
  return BigInt(projected) >= BigInt(local) ? projected : local;
}

function mergeProjectedCertainty(local: CompanionReadDispatchCertainty,
  projected: CompanionReadDispatchCertainty): CompanionReadDispatchCertainty {
  // A central projection may prove that a pre-dispatch reservation never sent,
  // but it cannot erase settled evidence already persisted locally.
  return local === 'SENT' && projected === 'NOT_SENT' ? 'SENT' : projected;
}

function requestHasDispatchEvidence(request: CompanionReadBudgetRequestV2): boolean {
  return request.attemptIds.length > 0 || request.reservedUsdMicros !== '0' || request.actualUsdMicros !== '0';
}

function journalDispatchCertainty(requests: CompanionReadBudgetRequestV2[]): CompanionReadDispatchCertainty {
  if (requests.some((request) => request.dispatchCertainty === 'UNKNOWN')) return 'UNKNOWN';
  return requests.some((request) => request.dispatchCertainty === 'SENT') ? 'SENT' : 'NOT_SENT';
}

function aggregateTotals(requests: CompanionReadBudgetRequestV2[]): CompanionReadBudgetJournalV2['totals'] {
  return {
    attemptIds: [...new Set(requests.flatMap((request) => request.attemptIds))].slice(0, 24),
    reservedUsdMicros: requests.reduce((total, request) => total + BigInt(request.reservedUsdMicros), 0n).toString(),
    actualUsdMicros: requests.reduce((total, request) => total + BigInt(request.actualUsdMicros), 0n).toString(),
    inputTokens: requests.reduce((total, request) => total + request.inputTokens, 0),
    outputTokens: requests.reduce((total, request) => total + request.outputTokens, 0),
  };
}

/** Reconcile every bounded v2 phase against its own central capability request. */
export async function reconcileCompanionReadJournal(journal: CompanionReadBudgetJournalV2,
  getProjection: (requestId: string) => Promise<CompanionReadUsageProjection>,
  isNotFound: (error: unknown) => boolean): Promise<CompanionReadBudgetJournalV2> {
  if (journal.requests.length > 3 || new Set(journal.requests.map(({ requestId }) => requestId)).size !== journal.requests.length) {
    throw new TypeError('Invalid Companion READ journal');
  }
  const requests: CompanionReadBudgetRequestV2[] = await Promise.all(journal.requests.map(async (request): Promise<CompanionReadBudgetRequestV2> => {
    try {
      const projection = await getProjection(request.requestId);
      const projectedCertainty = companionReadRequestCertainty(projection);
      const dispatchCertainty = isDispatchCertainty(projectedCertainty)
        ? mergeProjectedCertainty(request.dispatchCertainty, projectedCertainty)
        : request.dispatchCertainty;
      const projectedAttemptIds = Array.isArray(projection.attemptIds)
        ? projection.attemptIds.filter((id): id is string => typeof id === 'string') : [];
      return {
        ...request,
        dispatchCertainty,
        attemptIds: [...new Set([...request.attemptIds, ...projectedAttemptIds])].slice(0, 8),
        reservedUsdMicros: mergeMicros(request.reservedUsdMicros, projection.reservedUsdMicros),
        actualUsdMicros: mergeMicros(request.actualUsdMicros, projection.actualUsdMicros),
      };
    } catch (error) {
      let definitiveNotFound = false;
      try { definitiveNotFound = isNotFound(error); } catch { /* A broken classifier is not proof of absence. */ }
      if (definitiveNotFound && request.dispatchCertainty === 'UNKNOWN' && !requestHasDispatchEvidence(request)) {
        return { ...request, dispatchCertainty: 'NOT_SENT' as const };
      }
      return request;
    }
  }));
  const phase = journalDispatchCertainty(requests);
  return { ...journal, phase, requests, totals: aggregateTotals(requests) };
}
