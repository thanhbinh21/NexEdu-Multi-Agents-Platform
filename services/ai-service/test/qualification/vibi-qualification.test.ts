import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiCapabilityRequest, AiRequestView } from '@lms/types';
import {
  authorizeVibiQualificationCase,
  loadVibiQualificationGrant,
  parseVibiQualificationCases,
  runVibiQualificationCases,
} from '../../src/qualification/vibi-qualification.js';
import { VIBI_MODELS } from '../../src/agent-core/policies/ai-policy.js';

const NOW = Date.now();
const grantBase = {
  version: 1,
  grantId: '11111111-1111-4111-8111-111111111111',
  actorId: 'qualification-actor',
  accountAlias: 'vibi-dev',
  startsAt: new Date(NOW - 1_000).toISOString(),
  expiresAt: new Date(NOW + 60_000).toISOString(),
  termsVersion: 'vibi-terms-v1',
  dataClass: 'SYNTHETIC_PUBLIC',
  maxInputTokensPerCall: 1000,
  maxOutputTokensPerCall: 300,
  maxUsdMicros: 20,
  maxPhysicalCalls: 2,
  cases: [
    { requestId: '22222222-2222-4222-8222-222222222221', requestHash: '', model: VIBI_MODELS[0] },
    { requestId: '22222222-2222-4222-8222-222222222222', requestHash: '', model: VIBI_MODELS[1] },
  ],
} as const;

function request(requestId: string, termsVersion = 'vibi-terms-v1'): AiCapabilityRequest {
  return {
    requestId,
    purpose: 'research-text',
    provenance: { source: 'SYSTEM', actorId: 'qualification-actor', requestId },
    inputHash: 'a'.repeat(64),
    inputSchema: 'research.plan.v2',
    dataPolicy: 'GENERAL',
    consent: { accepted: true, profileVersion: 'vibi-qualification-v1', termsVersion },
    input: { prompt: 'Synthetic public documentation comparison.' },
    options: { maxOutputTokens: 100 },
    deadlineAt: new Date(NOW + 30_000).toISOString(),
  };
}

function grantJson() {
  const cases = [
    { ...grantBase.cases[0], requestHash: serviceBodyHash(request(grantBase.cases[0].requestId)) },
    { ...grantBase.cases[1], requestHash: serviceBodyHash(request(grantBase.cases[1].requestId)) },
  ];
  return JSON.stringify({ ...grantBase, cases });
}

describe('Vibi qualification', () => {
  it('requires a current strict grant with the synthetic/public attestation', () => {
    expect(() => loadVibiQualificationGrant({}, NOW)).toThrow();
    expect(() => loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: JSON.stringify({ ...JSON.parse(grantJson()), extra: true }) }, NOW)).toThrow();
    expect(() => loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: JSON.stringify({ ...JSON.parse(grantJson()), dataClass: 'PRIVATE' }) }, NOW)).toThrow();
    expect(loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: grantJson() }, NOW).definition.dataClass).toBe('SYNTHETIC_PUBLIC');
  });

  it.each([
    { maxPhysicalCalls: 17 }, { maxUsdMicros: 1_000_001 }, { maxInputTokensPerCall: 24_001 },
    { maxOutputTokensPerCall: 6_001 }, { expiresAt: new Date(NOW + 46 * 60_000).toISOString() },
  ])('rejects grants above the approved pilot ceiling (%j)', (override) => {
    const raw = JSON.stringify({ ...JSON.parse(grantJson()), ...override });
    expect(() => loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: raw }, NOW)).toThrow();
  });

  it('binds ordered case requests, model, actor, and consent to the grant before dispatch', () => {
    const grant = loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: grantJson() }, NOW);
    const cases = [
      { request: request(grant.definition.cases[0]!.requestId), model: grant.definition.cases[0]!.model },
      { request: request(grant.definition.cases[1]!.requestId), model: grant.definition.cases[1]!.model },
    ];
    expect(parseVibiQualificationCases(JSON.stringify(cases), grant, NOW)).toHaveLength(2);
    expect(() => parseVibiQualificationCases(JSON.stringify([...cases].reverse()), grant, NOW)).toThrow();
    expect(() => parseVibiQualificationCases(JSON.stringify([{ ...cases[0], request: { ...cases[0]!.request, provenance: { ...cases[0]!.request.provenance, actorId: 'other' } } }, cases[1]]), grant, NOW)).toThrow();
    expect(() => parseVibiQualificationCases(JSON.stringify([{ ...cases[0], request: request(cases[0]!.request.requestId, 'wrong-terms') }, cases[1]]), grant, NOW)).toThrow();
  });

  it('authorizes provider-neutral Creator text schemas on the Vibi qualification route', () => {
    const textRequest: AiCapabilityRequest = {
      ...request(grantBase.cases[0].requestId),
      purpose: 'creator-metadata',
      inputSchema: 'draft.text.v1',
      input: { prompt: 'Synthetic public title extraction.', schema: {
        type: 'object', properties: { title: { type: 'string' } }, required: ['title'], additionalProperties: false,
      } },
    };
    const grantRaw = JSON.parse(grantJson()) as Record<string, any>;
    grantRaw.maxPhysicalCalls = 1;
    grantRaw.cases = [{ requestId: textRequest.requestId, requestHash: serviceBodyHash(textRequest), model: VIBI_MODELS[0] }];
    const grant = loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: JSON.stringify(grantRaw) }, NOW);

    expect(authorizeVibiQualificationCase(grant, textRequest, VIBI_MODELS[0], NOW)).toEqual(textRequest);
  });

  it('runs sequentially and stops after the first non-settled or unreadable case', async () => {
    const cases = [
      { request: request(grantBase.cases[0].requestId), model: grantBase.cases[0].model },
      { request: request(grantBase.cases[1].requestId), model: grantBase.cases[1].model },
    ];
    const submit = vi.fn(async (item: typeof cases[number]) => ({
      requestId: item.request.requestId,
      status: 'UNKNOWN',
      expiresAt: item.request.deadlineAt,
    }) as AiRequestView);
    const readback = vi.fn(async () => ({ actualUsdMicros: '0', reservedUsdMicros: '10', dispatchCertainty: 'UNKNOWN',
      generateDispatchState: 'UNKNOWN', physicalPhases: [{ attemptId: 'attempt-1', phase: 'GENERATE', state: 'UNKNOWN' }],
      costBasis: 'ESTIMATED' }) as any);
    const result = await runVibiQualificationCases(cases, submit, readback);
    expect(result.status).toBe('STOPPED');
    expect(submit).toHaveBeenCalledTimes(1);
    expect(readback).toHaveBeenCalledTimes(1);
    expect(result.reservedUsdMicros).toBe('10');
    expect(result.cases[0]?.costBasis).toBe('ESTIMATED');
    expect(JSON.stringify(result)).not.toContain('result');
  });

  it('distinguishes a confirmed pre-dispatch refusal from an uncertain send', async () => {
    const cases = grantBase.cases.map(entry => ({ request: request(entry.requestId), model: entry.model }));
    const submit = vi.fn(async (item: typeof cases[number]) => ({
      requestId: item.request.requestId, status: 'FAILED' as const, expiresAt: item.request.deadlineAt,
    }));
    const readback = vi.fn(async () => ({ attemptIds: [], actualUsdMicros: '0', reservedUsdMicros: '0',
      dispatchCertainty: 'NOT_SENT' as const, generateDispatchState: 'NOT_SENT' as const, physicalPhases: [] }));
    await expect(runVibiQualificationCases(cases, submit, readback)).resolves.toMatchObject({
      status: 'STOPPED', stopReason: 'NOT_DISPATCHED', physicalCalls: 0,
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('returns only bounded ledger metadata after settled cases', async () => {
    const cases = [
      { request: request(grantBase.cases[0].requestId), model: grantBase.cases[0].model },
      { request: request(grantBase.cases[1].requestId), model: grantBase.cases[1].model },
    ];
    const submit = vi.fn(async (item: typeof cases[number]) => ({
      requestId: item.request.requestId,
      status: 'SETTLED',
      expiresAt: item.request.deadlineAt,
      result: { text: 'do not disclose' },
    }) as unknown as AiRequestView);
    const readback = vi.fn(async () => ({ actualUsdMicros: '0', reservedUsdMicros: '5', dispatchCertainty: 'SENT',
      generateDispatchState: 'SENT', physicalPhases: [{ attemptId: 'attempt-1', phase: 'GENERATE', state: 'SENT' }],
      costBasis: 'ESTIMATED', inputTokens: 120, outputTokens: 40, cachedTokens: 10 }) as any);
    const grant = loadVibiQualificationGrant({ NEXEDU_VIBI_QUALIFICATION_JSON: grantJson() }, NOW);
    const result = await runVibiQualificationCases(cases, submit, readback, grant);
    expect(result).toMatchObject({ status: 'COMPLETE', completedCases: 2, physicalCalls: 2, reservedUsdMicros: '10' });
    expect(result.cases[0]).toMatchObject({ costBasis: 'ESTIMATED', inputTokens: 120, outputTokens: 40, cachedTokens: 10 });
    expect(JSON.stringify(result)).not.toContain('do not disclose');
    expect(submit).toHaveBeenCalledTimes(2);
    expect(readback).toHaveBeenCalledTimes(2);
  });

  it('stops before the next call when gateway usage cannot reconcile the ledger', async () => {
    const cases = grantBase.cases.map(({ requestId, model }) => ({ request: request(requestId), model }));
    const submit = vi.fn(async ({ request }: typeof cases[number]) => ({ requestId: request.requestId,
      status: 'SETTLED' as const, expiresAt: request.deadlineAt }));
    const readback = vi.fn(async () => ({ attemptIds: ['attempt-1'], actualUsdMicros: '5', reservedUsdMicros: '0',
      dispatchCertainty: 'SENT' as const, generateDispatchState: 'SENT' as const,
      physicalPhases: [{ attemptId: 'attempt-1', phase: 'GENERATE' as const, state: 'SENT' as const }],
      costBasis: 'ESTIMATED' as const, inputTokens: 120, outputTokens: 40 }));
    const reconcile = vi.fn(async () => undefined);
    const result = await runVibiQualificationCases(cases, submit, readback, undefined, reconcile);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'GATEWAY_ACCOUNTING_UNRECONCILED', physicalCalls: 1 });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(reconcile).toHaveBeenCalledWith(1, 5n, { inputTokens: 120, outputTokens: 40 });
  });
});
