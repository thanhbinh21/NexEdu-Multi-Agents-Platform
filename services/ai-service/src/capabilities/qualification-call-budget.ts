import type { AiCapabilityRequest } from '@lms/types';

export const QUALIFICATION_CALL_BUDGET = Symbol('QUALIFICATION_CALL_BUDGET');

export type QualificationCallBudgetLimits = {
  maxPhysicalCalls: number;
  maxOperatorCalls: number;
  maxOperatorTools: number;
  maxCompanionGenerationsPerTurn: number;
  maxCountTokensCalls?: number;
  maxGenerateCalls?: number;
  maxGeminiCountTokensCalls?: number;
  maxGeminiGenerateCalls?: number;
  maxOpenRouterGenerateCalls?: number;
  maxGroqGenerateCalls?: number;
  maxDecisionInputTokens?: number;
  maxDecisionOutputTokens?: number;
  maxInputTokens?: number;
  maxOutputTokens?: number;
  maxUsdMicros?: number;
  noRetry?: boolean;
  expiresAtMs?: number;
};

type GenerationUsage = { inputTokens: number; outputTokens: number; usdMicros: number };
type MeteredProvider = 'gemini' | 'openrouter' | 'groq' | 'deepseek';
export type QualificationBudgetUsageSnapshot = {
  calls: number;
  countTokensCalls: number;
  generateCalls: number;
  inputTokens: number;
  outputTokens: number;
  usdMicros: number;
  reserved: GenerationUsage;
  seenRequestPhases: string[];
  windowDeadlineMs?: number;
  providerPhaseCalls?: { geminiCountTokensCalls: number; geminiGenerateCalls: number; openRouterGenerateCalls: number;
    groqGenerateCalls?: number; deepseekGenerateCalls?: number };
  openRouterCostAnomaly?: boolean;
  freeProviderCostAnomaly?: boolean;
};
type Reservation = { requestIds: Set<string>; phases: Set<string> };

export class QualificationCallBudget {
  private readonly callsByResource = new Map<string, Reservation>();
  private readonly countTokensReservations = new Map<string, number>();
  private readonly generationReservations = new Map<string, GenerationUsage>();
  private readonly seenRequestPhases = new Set<string>();
  private providerPhaseCalls = { geminiCountTokensCalls: 0, geminiGenerateCalls: 0, openRouterGenerateCalls: 0,
    groqGenerateCalls: 0, deepseekGenerateCalls: 0 };
  private openRouterCostAnomaly = false;
  private freeProviderCostAnomaly = false;
  private calls = 0;
  private ctCalls = 0;
  private genCalls = 0;
  private readonly used: GenerationUsage = { inputTokens: 0, outputTokens: 0, usdMicros: 0 };
  private readonly reserved: GenerationUsage = { inputTokens: 0, outputTokens: 0, usdMicros: 0 };
  private readonly windowDeadlineMs?: number;

  constructor(
    readonly limits: QualificationCallBudgetLimits,
    readonly providerDispatchAllowed = true,
    initialSnapshot?: Partial<QualificationBudgetUsageSnapshot>,
  ) {
    const { maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn } = limits;
    if (![maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn]
      .every(value => Number.isSafeInteger(value) && value > 0)
      || maxPhysicalCalls > 180 || maxOperatorCalls > 6 || maxOperatorTools > 8
      || maxCompanionGenerationsPerTurn > 3
      || (limits.maxCountTokensCalls !== undefined && (!Number.isSafeInteger(limits.maxCountTokensCalls) || limits.maxCountTokensCalls <= 0 || limits.maxCountTokensCalls > 180))
      || (limits.maxGenerateCalls !== undefined && (!Number.isSafeInteger(limits.maxGenerateCalls) || limits.maxGenerateCalls <= 0 || limits.maxGenerateCalls > 180))
      || [limits.maxGeminiCountTokensCalls, limits.maxGeminiGenerateCalls, limits.maxOpenRouterGenerateCalls, limits.maxGroqGenerateCalls]
        .some(value => value !== undefined && (!Number.isSafeInteger(value) || value <= 0 || value > 180))
      || [limits.maxDecisionInputTokens, limits.maxDecisionOutputTokens, limits.maxInputTokens, limits.maxOutputTokens]
        .some(value => value !== undefined && (!Number.isSafeInteger(value) || value <= 0))
      || limits.maxUsdMicros !== undefined && (!Number.isSafeInteger(limits.maxUsdMicros) || limits.maxUsdMicros < 0)
      || (limits.expiresAtMs !== undefined && (!Number.isSafeInteger(limits.expiresAtMs) || limits.expiresAtMs < 0))) {
      throw new TypeError('INVALID_QUALIFICATION_CALL_BUDGET');
    }
    if (initialSnapshot) {
      const counts = [initialSnapshot.calls, initialSnapshot.countTokensCalls, initialSnapshot.generateCalls,
        initialSnapshot.inputTokens, initialSnapshot.outputTokens, initialSnapshot.usdMicros,
        initialSnapshot.reserved?.inputTokens, initialSnapshot.reserved?.outputTokens, initialSnapshot.reserved?.usdMicros,
        initialSnapshot.windowDeadlineMs, initialSnapshot.providerPhaseCalls?.geminiCountTokensCalls,
        initialSnapshot.providerPhaseCalls?.geminiGenerateCalls, initialSnapshot.providerPhaseCalls?.openRouterGenerateCalls,
        initialSnapshot.providerPhaseCalls?.groqGenerateCalls, initialSnapshot.providerPhaseCalls?.deepseekGenerateCalls];
      if (counts.some(value => value !== undefined && (!Number.isSafeInteger(value) || value < 0))) {
        throw new TypeError('INVALID_QUALIFICATION_CALL_BUDGET');
      }
      this.calls = initialSnapshot.calls ?? 0;
      this.ctCalls = initialSnapshot.countTokensCalls ?? 0;
      this.genCalls = initialSnapshot.generateCalls ?? 0;
      this.used.inputTokens = initialSnapshot.inputTokens ?? 0;
      this.used.outputTokens = initialSnapshot.outputTokens ?? 0;
      this.used.usdMicros = initialSnapshot.usdMicros ?? 0;
      this.reserved.inputTokens = initialSnapshot.reserved?.inputTokens ?? 0;
      this.reserved.outputTokens = initialSnapshot.reserved?.outputTokens ?? 0;
      this.reserved.usdMicros = initialSnapshot.reserved?.usdMicros ?? 0;
      this.windowDeadlineMs = initialSnapshot.windowDeadlineMs ?? limits.expiresAtMs;
      this.providerPhaseCalls = { ...this.providerPhaseCalls, ...initialSnapshot.providerPhaseCalls };
      this.openRouterCostAnomaly = initialSnapshot.openRouterCostAnomaly ?? false;
      this.freeProviderCostAnomaly = initialSnapshot.freeProviderCostAnomaly ?? false;
      for (const entry of initialSnapshot.seenRequestPhases ?? []) this.seenRequestPhases.add(entry);
    } else {
      this.windowDeadlineMs = limits.expiresAtMs;
    }
  }

  get physicalCalls(): number { return this.calls; }
  get countTokensCalls(): number { return this.ctCalls; }
  get generateCalls(): number { return this.genCalls; }
  get usage(): GenerationUsage { return { ...this.used }; }

  hasRemainingBudget(): boolean {
    if (!this.providerDispatchAllowed || this.calls >= this.limits.maxPhysicalCalls) return false;
    if (this.limits.maxCountTokensCalls !== undefined && this.ctCalls >= this.limits.maxCountTokensCalls) return false;
    if (this.limits.maxGenerateCalls !== undefined && this.genCalls >= this.limits.maxGenerateCalls) return false;
    if (this.limits.maxInputTokens !== undefined && this.used.inputTokens + this.reserved.inputTokens >= this.limits.maxInputTokens) return false;
    if (this.limits.maxOutputTokens !== undefined && this.used.outputTokens + this.reserved.outputTokens >= this.limits.maxOutputTokens) return false;
    if (this.limits.maxUsdMicros !== undefined && this.limits.maxUsdMicros > 0
      && this.used.usdMicros + this.reserved.usdMicros >= this.limits.maxUsdMicros) return false;
    return true;
  }

  applyRecoverySnapshot(initialSnapshot: Partial<QualificationBudgetUsageSnapshot>): void {
    const counts = [initialSnapshot.calls, initialSnapshot.countTokensCalls, initialSnapshot.generateCalls,
      initialSnapshot.inputTokens, initialSnapshot.outputTokens, initialSnapshot.usdMicros,
      initialSnapshot.reserved?.inputTokens, initialSnapshot.reserved?.outputTokens, initialSnapshot.reserved?.usdMicros,
      initialSnapshot.providerPhaseCalls?.geminiCountTokensCalls,
      initialSnapshot.providerPhaseCalls?.geminiGenerateCalls, initialSnapshot.providerPhaseCalls?.openRouterGenerateCalls,
      initialSnapshot.providerPhaseCalls?.groqGenerateCalls, initialSnapshot.providerPhaseCalls?.deepseekGenerateCalls];
    if (counts.some(value => value !== undefined && (!Number.isSafeInteger(value) || value < 0))) {
      throw new TypeError('INVALID_QUALIFICATION_CALL_BUDGET');
    }
    this.calls = initialSnapshot.calls ?? 0;
    this.ctCalls = initialSnapshot.countTokensCalls ?? 0;
    this.genCalls = initialSnapshot.generateCalls ?? 0;
    this.used.inputTokens = initialSnapshot.inputTokens ?? 0;
    this.used.outputTokens = initialSnapshot.outputTokens ?? 0;
    this.used.usdMicros = initialSnapshot.usdMicros ?? 0;
    this.reserved.inputTokens = initialSnapshot.reserved?.inputTokens ?? 0;
    this.reserved.outputTokens = initialSnapshot.reserved?.outputTokens ?? 0;
    this.reserved.usdMicros = initialSnapshot.reserved?.usdMicros ?? 0;
    this.providerPhaseCalls = {
      geminiCountTokensCalls: initialSnapshot.providerPhaseCalls?.geminiCountTokensCalls ?? 0,
      geminiGenerateCalls: initialSnapshot.providerPhaseCalls?.geminiGenerateCalls ?? 0,
      openRouterGenerateCalls: initialSnapshot.providerPhaseCalls?.openRouterGenerateCalls ?? 0,
      groqGenerateCalls: initialSnapshot.providerPhaseCalls?.groqGenerateCalls ?? 0,
      deepseekGenerateCalls: initialSnapshot.providerPhaseCalls?.deepseekGenerateCalls ?? 0,
    };
    this.openRouterCostAnomaly = initialSnapshot.openRouterCostAnomaly ?? false;
    this.freeProviderCostAnomaly = initialSnapshot.freeProviderCostAnomaly ?? false;
    this.seenRequestPhases.clear();
    for (const entry of initialSnapshot.seenRequestPhases ?? []) this.seenRequestPhases.add(entry);
  }

  snapshot(): QualificationBudgetUsageSnapshot {
    const { deepseekGenerateCalls, ...legacyPhaseCalls } = this.providerPhaseCalls;
    return {
      calls: this.calls,
      countTokensCalls: this.ctCalls,
      generateCalls: this.genCalls,
      ...this.used,
      reserved: { ...this.reserved },
      seenRequestPhases: [...this.seenRequestPhases],
      ...(this.windowDeadlineMs !== undefined ? { windowDeadlineMs: this.windowDeadlineMs } : {}),
      providerPhaseCalls: { ...legacyPhaseCalls, ...(deepseekGenerateCalls ? { deepseekGenerateCalls } : {}) },
      openRouterCostAnomaly: this.openRouterCostAnomaly,
      freeProviderCostAnomaly: this.freeProviderCostAnomaly,
    };
  }

  reserve(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', usage?: GenerationUsage, now = Date.now(), provider: MeteredProvider = 'gemini'): void {
    if (!this.providerDispatchAllowed) throw new QualificationCallLimitError();
    if (this.limits.expiresAtMs !== undefined && now >= this.limits.expiresAtMs) throw new QualificationCallLimitError();
    if (provider !== 'groq' && request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') throw new QualificationCallLimitError();
    if (provider !== 'gemini' && phase !== 'GENERATE' || provider === 'deepseek' && request.purpose !== 'operator-decision') throw new QualificationCallLimitError();
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key) ?? { requestIds: new Set<string>(), phases: new Set<string>() };
    const phaseKey = `${provider}:${request.purpose}:${resourceId}:${request.requestId}:${phase}`;
    const resourcePhaseKey = `${request.requestId}:${phase}`;
    const requestLimit = request.purpose === 'operator-decision' ? this.limits.maxOperatorCalls
      : request.purpose === 'companion-text' ? this.limits.maxCompanionGenerationsPerTurn : this.limits.maxPhysicalCalls;
    const noRetryBlocked = Boolean(this.limits.noRetry && this.seenRequestPhases.has(resourcePhaseKey));
    const phaseLimitBlocked = phase === 'COUNT_TOKENS'
      ? this.limits.maxCountTokensCalls !== undefined && this.ctCalls >= this.limits.maxCountTokensCalls
      : this.limits.maxGenerateCalls !== undefined && this.genCalls >= this.limits.maxGenerateCalls;
    const providerPhaseLimit = provider === 'groq' ? this.limits.maxGroqGenerateCalls
      : provider === 'deepseek' ? this.limits.maxGenerateCalls
      : provider === 'openrouter' ? phase === 'GENERATE' ? this.limits.maxOpenRouterGenerateCalls : 0
      : phase === 'COUNT_TOKENS' ? this.limits.maxGeminiCountTokensCalls : this.limits.maxGeminiGenerateCalls;
    const providerPhaseCount = provider === 'groq' ? this.providerPhaseCalls.groqGenerateCalls
      : provider === 'deepseek' ? this.providerPhaseCalls.deepseekGenerateCalls
      : provider === 'openrouter' ? this.providerPhaseCalls.openRouterGenerateCalls
      : phase === 'COUNT_TOKENS' ? this.providerPhaseCalls.geminiCountTokensCalls : this.providerPhaseCalls.geminiGenerateCalls;
    const exceedsCountTokensUsd = phase === 'COUNT_TOKENS' && usage !== undefined && (
      !Number.isSafeInteger(usage.usdMicros) || usage.usdMicros < 0 || this.overLimit('usdMicros', usage.usdMicros));
    const exceedsGeneration = phase === 'GENERATE' && usage !== undefined && (
      usage.inputTokens < 0 || usage.outputTokens < 0 || usage.usdMicros < 0
      || ![usage.inputTokens, usage.outputTokens, usage.usdMicros].every(Number.isSafeInteger)
      || (this.limits.maxDecisionInputTokens !== undefined && usage.inputTokens > this.limits.maxDecisionInputTokens)
      || (this.limits.maxDecisionOutputTokens !== undefined && usage.outputTokens > this.limits.maxDecisionOutputTokens)
      || this.overLimit('inputTokens', usage.inputTokens) || this.overLimit('outputTokens', usage.outputTokens)
      || this.overLimit('usdMicros', usage.usdMicros));
    if (provider === 'openrouter' && this.openRouterCostAnomaly || provider !== 'gemini' && this.freeProviderCostAnomaly
      || providerPhaseLimit !== undefined && providerPhaseCount >= providerPhaseLimit
      || this.calls >= this.limits.maxPhysicalCalls || noRetryBlocked || phaseLimitBlocked
      || resource.phases.has(resourcePhaseKey) || exceedsCountTokensUsd || exceedsGeneration
      || !resource.requestIds.has(request.requestId) && resource.requestIds.size >= requestLimit) {
      throw new QualificationCallLimitError();
    }
    resource.requestIds.add(request.requestId);
    resource.phases.add(resourcePhaseKey);
    this.callsByResource.set(key, resource);
    this.seenRequestPhases.add(resourcePhaseKey);
    this.calls += 1;
    if (provider === 'groq') this.providerPhaseCalls.groqGenerateCalls += 1;
    else if (provider === 'deepseek') this.providerPhaseCalls.deepseekGenerateCalls += 1;
    else if (provider === 'openrouter') this.providerPhaseCalls.openRouterGenerateCalls += 1;
    else if (phase === 'COUNT_TOKENS') this.providerPhaseCalls.geminiCountTokensCalls += 1;
    else this.providerPhaseCalls.geminiGenerateCalls += 1;
    if (phase === 'COUNT_TOKENS') {
      this.ctCalls += 1;
      if (usage && usage.usdMicros > 0) {
        this.countTokensReservations.set(phaseKey, usage.usdMicros);
        this.reserved.usdMicros += usage.usdMicros;
      }
      return;
    }
    this.genCalls += 1;
    if (usage) {
      this.generationReservations.set(phaseKey, usage);
      this.reserved.inputTokens += usage.inputTokens;
      this.reserved.outputTokens += usage.outputTokens;
      this.reserved.usdMicros += usage.usdMicros;
    }
  }

  settle(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', usage: GenerationUsage, provider: MeteredProvider = 'gemini'): void {
    const phaseKey = this.generationReservationKey(request, phase, provider);
    if (phase === 'COUNT_TOKENS') {
      const reservedUsd = this.countTokensReservations.get(phaseKey) ?? 0;
      if (this.countTokensReservations.delete(phaseKey)) {
        this.reserved.usdMicros -= reservedUsd;
      }
      const actualUsd = Number.isSafeInteger(usage.usdMicros) && usage.usdMicros >= 0
        ? usage.usdMicros : this.limitFor('usdMicros') ?? Number.MAX_SAFE_INTEGER;
      this.used.usdMicros += actualUsd;
      return;
    }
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

  release(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', provider: MeteredProvider = 'gemini'): void {
    if (provider !== 'groq' && request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') return;
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key);
    if (!resource?.phases.delete(`${request.requestId}:${phase}`)) return;
    if (phase === 'COUNT_TOKENS') {
      const phaseKey = this.generationReservationKey(request, phase, provider);
      const reservedUsd = this.countTokensReservations.get(phaseKey);
      if (reservedUsd !== undefined) {
        this.countTokensReservations.delete(phaseKey);
        this.reserved.usdMicros -= reservedUsd;
      }
      this.ctCalls -= 1;
    } else {
      const phaseKey = this.generationReservationKey(request, phase, provider);
      const reservation = this.generationReservations.get(phaseKey);
      if (reservation) {
        this.generationReservations.delete(phaseKey);
        this.reserved.inputTokens -= reservation.inputTokens;
        this.reserved.outputTokens -= reservation.outputTokens;
        this.reserved.usdMicros -= reservation.usdMicros;
      }
      this.genCalls -= 1;
    }
    if (!this.limits.noRetry) this.seenRequestPhases.delete(`${request.requestId}:${phase}`);
    this.calls -= 1;
    if (provider === 'groq') this.providerPhaseCalls.groqGenerateCalls -= 1;
    else if (provider === 'deepseek') this.providerPhaseCalls.deepseekGenerateCalls -= 1;
    else if (provider === 'openrouter') this.providerPhaseCalls.openRouterGenerateCalls -= 1;
    else if (phase === 'COUNT_TOKENS') this.providerPhaseCalls.geminiCountTokensCalls -= 1;
    else this.providerPhaseCalls.geminiGenerateCalls -= 1;
    if (![...resource.phases].some(value => value.startsWith(`${request.requestId}:`))) resource.requestIds.delete(request.requestId);
    if (!resource.phases.size) this.callsByResource.delete(key);
  }

  assertReserved(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', provider: MeteredProvider = 'gemini'): void {
    if (provider !== 'groq' && request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') throw new QualificationCallLimitError();
    const resource = request.resource?.id ?? request.requestId;
    if (!this.callsByResource.get(`${request.purpose}:${resource}`)?.phases.has(`${request.requestId}:${phase}`)) {
      throw new QualificationCallLimitError();
    }
  }

  markOpenRouterCostAnomaly(): void { this.openRouterCostAnomaly = true; }

  markFreeProviderCostAnomaly(): void { this.freeProviderCostAnomaly = true; }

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

  private generationReservationKey(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE', provider: MeteredProvider = 'gemini'): string {
    const resourceId = request.resource?.id ?? request.requestId;
    return `${provider}:${request.purpose}:${resourceId}:${request.requestId}:${phase}`;
  }
}

export class QualificationCallLimitError extends Error {
  constructor() { super('QUALIFICATION_CALL_LIMIT'); this.name = 'QualificationCallLimitError'; }
}
