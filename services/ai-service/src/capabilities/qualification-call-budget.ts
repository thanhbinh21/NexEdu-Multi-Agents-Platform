import type { AiCapabilityRequest } from '@lms/types';

export const QUALIFICATION_CALL_BUDGET = Symbol('QUALIFICATION_CALL_BUDGET');

export type QualificationCallBudgetLimits = {
  maxPhysicalCalls: number;
  maxOperatorCalls: number;
  maxOperatorTools: number;
  maxCompanionGenerationsPerTurn: number;
  maxInputTokens?: number;
  maxOutputTokens?: number;
  maxUsdMicros?: number;
};

type GenerationUsage = { inputTokens: number; outputTokens: number; usdMicros: number };
type Reservation = { requestIds: Set<string>; phases: Set<string> };

export class QualificationCallBudget {
  private readonly callsByResource = new Map<string, Reservation>();
  private readonly generationReservations = new Map<string, GenerationUsage>();
  private calls = 0;
  private readonly used: GenerationUsage = { inputTokens: 0, outputTokens: 0, usdMicros: 0 };
  private readonly reserved: GenerationUsage = { inputTokens: 0, outputTokens: 0, usdMicros: 0 };

  constructor(readonly limits: QualificationCallBudgetLimits, readonly providerDispatchAllowed = true) {
    const { maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn } = limits;
    if (![maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn]
      .every(value => Number.isSafeInteger(value) && value > 0)
      || maxPhysicalCalls > 180 || maxOperatorCalls > 6 || maxOperatorTools > 8
      || maxCompanionGenerationsPerTurn > 3
      || [limits.maxInputTokens, limits.maxOutputTokens, limits.maxUsdMicros]
        .some(value => value !== undefined && (!Number.isSafeInteger(value) || value <= 0))) {
      throw new TypeError('INVALID_QUALIFICATION_CALL_BUDGET');
    }
  }

  get physicalCalls(): number { return this.calls; }

  reserve(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', usage?: GenerationUsage): void {
    if (!this.providerDispatchAllowed) throw new QualificationCallLimitError();
    if (request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') throw new QualificationCallLimitError();
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key) ?? { requestIds: new Set<string>(), phases: new Set<string>() };
    const phaseKey = `${request.purpose}:${resourceId}:${request.requestId}:${phase}`;
    const resourcePhaseKey = `${request.requestId}:${phase}`;
    const requestLimit = request.purpose === 'operator-decision' ? this.limits.maxOperatorCalls
      : this.limits.maxCompanionGenerationsPerTurn;
    const exceeds = phase === 'GENERATE' && usage && (usage.inputTokens < 0 || usage.outputTokens < 0 || usage.usdMicros < 0
      || ![usage.inputTokens, usage.outputTokens, usage.usdMicros].every(Number.isSafeInteger)
      || this.overLimit('inputTokens', usage.inputTokens) || this.overLimit('outputTokens', usage.outputTokens)
      || this.overLimit('usdMicros', usage.usdMicros));
    if (this.calls >= this.limits.maxPhysicalCalls || resource.phases.has(resourcePhaseKey) || exceeds
      || !resource.requestIds.has(request.requestId) && resource.requestIds.size >= requestLimit) {
      throw new QualificationCallLimitError();
    }
    resource.requestIds.add(request.requestId);
    resource.phases.add(resourcePhaseKey);
    this.callsByResource.set(key, resource);
    this.calls += 1;
    if (phase === 'GENERATE' && usage) {
      this.generationReservations.set(phaseKey, usage);
      this.reserved.inputTokens += usage.inputTokens;
      this.reserved.outputTokens += usage.outputTokens;
      this.reserved.usdMicros += usage.usdMicros;
    }
  }

  settle(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', usage: GenerationUsage): void {
    if (phase !== 'GENERATE') return;
    const resourceId = request.resource?.id ?? request.requestId;
    const phaseKey = this.generationReservationKey(request, phase);
    const reservation = this.generationReservations.get(phaseKey);
    if (!reservation) return;
    this.generationReservations.delete(phaseKey);
    this.reserved.inputTokens -= reservation.inputTokens;
    this.reserved.outputTokens -= reservation.outputTokens;
    this.reserved.usdMicros -= reservation.usdMicros;
    for (const key of ['inputTokens', 'outputTokens', 'usdMicros'] as const) {
      const actual = Number.isSafeInteger(usage[key]) && usage[key] >= 0
        ? usage[key] : this.limitFor(key) ?? Number.MAX_SAFE_INTEGER;
      this.used[key] += actual;
    }
  }

  release(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE'): void {
    if (request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') return;
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key);
    if (!resource?.phases.delete(`${request.requestId}:${phase}`)) return;
    if (phase === 'GENERATE') {
      const phaseKey = this.generationReservationKey(request, phase);
      const reservation = this.generationReservations.get(phaseKey);
      if (reservation) {
        this.generationReservations.delete(phaseKey);
        this.reserved.inputTokens -= reservation.inputTokens;
        this.reserved.outputTokens -= reservation.outputTokens;
        this.reserved.usdMicros -= reservation.usdMicros;
      }
    }
    this.calls -= 1;
    if (![...resource.phases].some(value => value.startsWith(`${request.requestId}:`))) resource.requestIds.delete(request.requestId);
    if (!resource.phases.size) this.callsByResource.delete(key);
  }

  assertReserved(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE'): void {
    if (request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') throw new QualificationCallLimitError();
    const resource = request.resource?.id ?? request.requestId;
    if (!this.callsByResource.get(`${request.purpose}:${resource}`)?.phases.has(`${request.requestId}:${phase}`)) {
      throw new QualificationCallLimitError();
    }
  }

  operatorBudget<T extends { generationSlots: number; readSlots: number; toolSlots: number; activeMs: number }>(budget: T): T {
    return { ...budget, generationSlots: Math.min(budget.generationSlots, this.limits.maxOperatorCalls),
      toolSlots: Math.min(budget.toolSlots, this.limits.maxOperatorTools) };
  }

  companionGenerationLimit(currentLimit: number): number {
    return Math.min(currentLimit, this.limits.maxCompanionGenerationsPerTurn);
  }

  private overLimit(key: keyof GenerationUsage, next: number): boolean {
    const limit = this.limitFor(key);
    return limit !== undefined && this.used[key] + this.reserved[key] + next > limit;
  }

  private limitFor(key: keyof GenerationUsage): number | undefined {
    return key === 'inputTokens' ? this.limits.maxInputTokens
      : key === 'outputTokens' ? this.limits.maxOutputTokens : this.limits.maxUsdMicros;
  }

  private generationReservationKey(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE'): string {
    const resourceId = request.resource?.id ?? request.requestId;
    return `${request.purpose}:${resourceId}:${request.requestId}:${phase}`;
  }
}

export class QualificationCallLimitError extends Error {
  constructor() { super('QUALIFICATION_CALL_LIMIT'); this.name = 'QualificationCallLimitError'; }
}
