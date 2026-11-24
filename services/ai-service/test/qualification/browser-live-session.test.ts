import { describe, expect, it } from 'vitest';
import { parseBrowserLiveSession } from '../../src/qualification/browser-live-session.js';
import type { AiCapabilityRequest } from '@lms/types';

const startsAt = '2026-11-18T06:45:00.000Z';
const expiresAt = '2026-11-18T07:30:00.000Z';
const route = { model: 'gemini-3.5-flash-lite', projectId: '415316540602', profileVersion: 'profile', termsVersion: 'terms' };
const definition = {
  id: '5e364eda-83c9-47c4-8886-be17efa2a238', actorId: 'learner-1', startsAt, expiresAt,
  companion: route, operator: route, publicRoadmapIds: ['roadmap.sql'],
  maxCount: 12, maxGenerate: 12, maxInputTokens: 144000, maxOutputTokens: 36000, maxUsdMicros: 2000,
};

describe('browser LIVE session scope', () => {
  it('admits only the verified actor during the claimed session window', async () => {
    const session = parseBrowserLiveSession(JSON.stringify(definition));
    const now = Date.parse(startsAt) + 1000;
    expect(session.allows('learner-1', now)).toBe(false);
    await session.bind(async () => true);
    expect(session.allows('learner-1', now)).toBe(true);
    expect(session.allows('learner-2', now)).toBe(false);
    expect(session.allows('learner-1', Date.parse(expiresAt))).toBe(false);
    session.stop();
    expect(session.allows('learner-1', now)).toBe(false);
  });

  it('rejects a reused session and a window exceeding 45 minutes', async () => {
    const session = parseBrowserLiveSession(JSON.stringify(definition));
    await expect(session.bind(async () => false)).rejects.toThrow('BROWSER_LIVE_SESSION_ALREADY_BOUND');
    expect(session.allows('learner-1', Date.parse(startsAt) + 1000)).toBe(false);
    expect(() => parseBrowserLiveSession(JSON.stringify({ ...definition, expiresAt: '2026-11-18T07:30:01.000Z' })))
      .toThrow('INVALID_BROWSER_LIVE_SESSION');
  });

  it('shares one phase meter across both lanes and keeps the last authorized GENERATE available', async () => {
    const session = parseBrowserLiveSession(JSON.stringify({ ...definition, maxCount: 2, maxGenerate: 2 }));
    const now = Date.parse(startsAt) + 1000;
    await session.bind(async () => true);
    const companion = { purpose: 'companion-text', requestId: 'first' } as AiCapabilityRequest;
    const operator = { purpose: 'operator-decision', requestId: 'second' } as AiCapabilityRequest;
    for (const request of [companion, operator]) {
      expect(session.allows(definition.actorId, now)).toBe(true);
      session.budget.reserve(request, 'COUNT_TOKENS', undefined, now);
      session.budget.reserve(request, 'GENERATE', { inputTokens: 100, outputTokens: 50, usdMicros: 10 }, now);
    }
    expect(session.budget.snapshot()).toMatchObject({ countTokensCalls: 2, generateCalls: 2, reserved: { usdMicros: 20 } });
    expect(session.allows(definition.actorId, now)).toBe(false);
    expect(() => session.budget.reserve(operator, 'GENERATE', undefined, now)).toThrow();
  });

  it('enforces Companion-only lane scope and denies Operator even if an operator route is present', async () => {
    const companionOnlyWithoutOp = parseBrowserLiveSession(JSON.stringify({
      ...definition,
      operator: undefined,
      scope: 'COMPANION_ONLY',
    }));
    const companionOnlyWithOp = parseBrowserLiveSession(JSON.stringify({
      ...definition,
      scope: 'COMPANION_ONLY',
    }));
    const now = Date.parse(startsAt) + 1000;
    await companionOnlyWithoutOp.bind(async () => true);
    await companionOnlyWithOp.bind(async () => true);

    expect(companionOnlyWithoutOp.allows('learner-1', now, 'COMPANION')).toBe(true);
    expect(companionOnlyWithoutOp.allows('learner-1', now, 'OPERATOR')).toBe(false);
    expect(companionOnlyWithOp.allows('learner-1', now, 'COMPANION')).toBe(true);
    expect(companionOnlyWithOp.allows('learner-1', now, 'OPERATOR')).toBe(false);
    expect(() => parseBrowserLiveSession(JSON.stringify({ ...definition, operator: undefined })))
      .toThrow('INVALID_BROWSER_LIVE_SESSION');
  });

  it('enforces an independent Operator-only grant even with a configured Companion route', async () => {
    const session = parseBrowserLiveSession(JSON.stringify({ ...definition, scope: 'OPERATOR_ONLY' }));
    const now = Date.parse(startsAt) + 1000;
    await session.bind(async () => true);

    expect(session.allows('learner-1', now, 'OPERATOR')).toBe(true);
    expect(session.allows('learner-1', now, 'COMPANION')).toBe(false);
    expect(() => parseBrowserLiveSession(JSON.stringify({ ...definition, scope: 'OPERATOR_ONLY', operator: undefined })))
      .toThrow('INVALID_BROWSER_LIVE_SESSION');
  });
});
