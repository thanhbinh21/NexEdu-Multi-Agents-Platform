import { describe, expect, it } from 'vitest';
import {
  buildSyntheticHistoricalUsage,
  buildSyntheticRuntimeDemoData,
  SYNTHETIC_REPORT_SOURCE,
  assertLocalSyntheticAiTarget,
} from '../../scripts/development/ai-demo-synthetic-seed.mjs';

describe('AI synthetic demo seed builders and safety invariants', () => {
  it('refuses non-local hosts or non-ai databases', () => {
    expect(() => assertLocalSyntheticAiTarget('postgresql://u:p@ep-cool.aws.neon.tech/nexedu_ai')).toThrow('SYNTHETIC_DEMO_LOCAL_ONLY');
    expect(() => assertLocalSyntheticAiTarget('postgresql://u:p@127.0.0.1:5433/nexedu_catalog')).toThrow('SYNTHETIC_DEMO_LOCAL_ONLY');
    expect(() => assertLocalSyntheticAiTarget('postgresql://u:p@127.0.0.1:5433/nexedu_ai')).not.toThrow();
  });

  it('builds isolated SYNTHETIC_DEMO_REPORT_ONLY usage rows within the 7-day window without UNKNOWN or RESERVED states', () => {
    const now = new Date('2026-12-06T08:00:00.000Z');
    const { requests, attempts } = buildSyntheticHistoricalUsage(now);

    expect(SYNTHETIC_REPORT_SOURCE).toBe('SYNTHETIC_DEMO_REPORT_ONLY');
    expect(requests.length).toBeGreaterThanOrEqual(12);
    expect(attempts.length).toBe(requests.length);
    expect(requests.every(r => r.source === 'SYNTHETIC_DEMO_REPORT_ONLY' && r.id.startsWith('syn-demo-req-'))).toBe(true);
    expect(requests.every(r => r.createdAt >= new Date(now.getTime() - 7 * 86_400_000) && r.createdAt <= now)).toBe(true);
    expect(attempts.every(a => a.source === 'SYNTHETIC_DEMO_REPORT_ONLY' && a.dispatchState === 'SETTLED')).toBe(true);
    expect(requests.some(r => r.capability === 'career-intelligence' && r.routingSnapshot?.operation === 'ROADMAP_GENERATION')).toBe(true);
    expect(requests.some(r => (r.model ?? '').includes('deepseek'))).toBe(true);
  });

  it('builds strictly terminal COMPLETED runtime/check-in/study-coach entities with coherent composite FKs', () => {
    const now = new Date('2026-12-06T08:00:00.000Z');
    const data = buildSyntheticRuntimeDemoData(now);

    expect(data.sessions.length).toBeGreaterThanOrEqual(4);
    expect(data.runs.length).toBeGreaterThanOrEqual(8);
    expect(data.childTasks.length).toBeGreaterThanOrEqual(4);

    for (const s of data.sessions) {
      expect(s.status).toBe('COMPLETED');
      expect(s.id.startsWith('demo-synthetic-session-')).toBe(true);
    }
    const sessionKeys = new Set(data.sessions.map(s => `${s.id}|${s.ownerId}|${s.conversationId}`));
    const runMap = new Map(data.runs.map(r => [r.id, r]));
    const resMap = new Map(data.reservations.map(r => [r.id, r]));

    for (const run of data.runs) {
      expect(run.status).toBe('COMPLETED');
      expect(run.requestId.startsWith('demo-synthetic-')).toBe(true);
      expect(run.payloadExpiresAt.getTime()).toBeLessThanOrEqual(run.createdAt.getTime() + 7 * 86_400_000);
      if (run.sessionId) {
        expect(run.sourcePacketHash).toBeTruthy();
        expect(sessionKeys.has(`${run.sessionId}|${run.ownerId}|${run.conversationId}`)).toBe(true);
      }
    }
    for (const child of data.childTasks) {
      expect(child.status).toBe('COMPLETED');
      const run = runMap.get(child.parentRunId);
      const res = resMap.get(child.allocationId);
      expect(run).toBeDefined();
      expect(res?.runId).toBe(child.parentRunId);
      if (child.sessionId) {
        expect(run?.sessionId).toBe(child.sessionId);
        expect(sessionKeys.has(`${child.sessionId}|${child.ownerId}|${child.conversationId}`)).toBe(true);
      }
    }
    expect(data.childTasks.some(c => c.kind === 'STUDY_COACH')).toBe(true);
    expect(data.childTasks.some(c => c.kind === 'KNOWLEDGE_ANALYST')).toBe(true);
  });
});
