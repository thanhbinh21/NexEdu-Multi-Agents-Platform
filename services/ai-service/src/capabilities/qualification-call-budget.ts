import type { AiCapabilityRequest } from '@lms/types';

export const QUALIFICATION_CALL_BUDGET = Symbol('QUALIFICATION_CALL_BUDGET');

export type QualificationCallBudgetLimits = {
  maxPhysicalCalls: number;
  maxOperatorCalls: number;
  maxOperatorTools: number;
  maxCompanionGenerationsPerTurn: number;
};

export class QualificationCallBudget {
  private readonly callsByResource = new Map<string, { requestIds: Set<string>; phases: Set<string> }>();
  private calls = 0;

  constructor(readonly limits: QualificationCallBudgetLimits) {
    const { maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn } = limits;
    if (![maxPhysicalCalls, maxOperatorCalls, maxOperatorTools, maxCompanionGenerationsPerTurn]
      .every(value => Number.isSafeInteger(value) && value > 0)
      || maxPhysicalCalls > 180 || maxOperatorCalls > 6 || maxOperatorTools > 8
      || maxCompanionGenerationsPerTurn > 3) throw new TypeError('INVALID_QUALIFICATION_CALL_BUDGET');
  }

  get physicalCalls(): number { return this.calls; }

  reserve(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE'): void {
    if (request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') throw new QualificationCallLimitError();
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key) ?? { requestIds: new Set<string>(), phases: new Set<string>() };
    const phaseKey = `${request.requestId}:${phase}`;
    const requestLimit = request.purpose === 'operator-decision' ? this.limits.maxOperatorCalls
      : this.limits.maxCompanionGenerationsPerTurn;
    if (this.calls >= this.limits.maxPhysicalCalls || resource.phases.has(phaseKey)
      || !resource.requestIds.has(request.requestId) && resource.requestIds.size >= requestLimit) {
      throw new QualificationCallLimitError();
    }
    resource.requestIds.add(request.requestId);
    resource.phases.add(phaseKey);
    this.callsByResource.set(key, resource);
    this.calls += 1;
  }

  release(request: AiCapabilityRequest, phase: 'COUNT_TOKENS' | 'GENERATE'): void {
    if (request.purpose !== 'operator-decision' && request.purpose !== 'companion-text') return;
    const resourceId = request.resource?.id ?? request.requestId;
    const key = `${request.purpose}:${resourceId}`;
    const resource = this.callsByResource.get(key);
    if (!resource?.phases.delete(`${request.requestId}:${phase}`)) return;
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
}

export class QualificationCallLimitError extends Error {
  constructor() { super('QUALIFICATION_CALL_LIMIT'); this.name = 'QualificationCallLimitError'; }
}
