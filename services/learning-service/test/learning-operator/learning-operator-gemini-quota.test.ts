import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  GeminiQuotaGuard, installGeminiQuotaGuard, validateGeminiQuotaConfig,
  readGeminiQuotaState, type GeminiQuotaConfig, type GeminiQuotaJournalRow, type GeminiQuotaProof,
} from '../../scripts/learning-operator-gemini-quota.js';

const proof: GeminiQuotaProof = {
  observedAt: new Date().toISOString(), source: 'PO_DIRECT_GEMINI_AI_STUDIO_CONFIRMATION', plan: 'Free', monthlyUsd: 0,
  project: 'WP09 comparison project', model: 'gemini-3.1-flash-lite',
  limits: { rpm: 15, rpd: 1500, tpm: 1_000_000, tpd: 10_000_000 },
  headroom: { rpm: 8, rpd: 48, tpm: 20_000, tpd: 200_000 },
};
const config: GeminiQuotaConfig = {
  schemaVersion: 1, provider: 'gemini', model: 'gemini-3.1-flash-lite', freeTierVerified: true, paidUsd: 0,
  proofPath: 'proof.json', proofSha256: createHash('sha256').update(JSON.stringify(proof)).digest('hex'),
  maxTasks: 3, maxDecisions: 24, maxRequests: 48, maxRequestBytes: 48_000, maxInputTokens: 131_072, maxOutputTokens: 1024,
  rpm: 8, rpd: 48, tpm: 20_000, tpd: 200_000,
  logPath: 'usage.jsonl',
};

function guard(rows: GeminiQuotaJournalRow[] = []) {
  return new GeminiQuotaGuard(config, proof, { writeJournal: async row => { rows.push(row as GeminiQuotaJournalRow); } });
}
function payload(inputTokens = 100, outputTokens = 1024) {
  const base = { generationConfig: { maxOutputTokens: outputTokens }, contents: [{ parts: [{ text: 'fixture' }] }] };
  return {
    count: JSON.stringify({ generateContentRequest: { model: 'models/gemini-3.1-flash-lite', ...base } }),
    generate: JSON.stringify(base),
    inputTokens,
  };
}
function fetchResponse(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }

afterEach(() => vi.restoreAllMocks());

describe('Gemini quota meter', () => {
  it('validates free-project proof and refuses ceilings beyond approved headroom', () => {
    expect(validateGeminiQuotaConfig(config, Buffer.from(JSON.stringify(proof)))).toBe(true);
    expect(() => validateGeminiQuotaConfig({ ...config, paidUsd: 1 }, Buffer.from(JSON.stringify(proof)))).toThrow();
    expect(() => validateGeminiQuotaConfig({ ...config, maxRequests: 49 }, Buffer.from(JSON.stringify(proof)))).toThrow();
    expect(() => validateGeminiQuotaConfig({ ...config, model: 'gemini-2.5-flash' }, Buffer.from(JSON.stringify(proof)))).toThrow();
  });

  it('accepts PO bounded ceilings without claiming verified remaining headroom', () => {
    const boundedProof = { ...proof, headroomBasis: 'PO_AUTHORIZED_BOUNDED_CEILINGS' as const };
    const boundedBytes = Buffer.from(JSON.stringify(boundedProof));
    const boundedConfig = { ...config, proofSha256: createHash('sha256').update(boundedBytes).digest('hex') };
    expect(validateGeminiQuotaConfig(boundedConfig, boundedBytes)).toBe(true);

    const browserProof = { ...boundedProof, source: 'AUTHENTICATED_GEMINI_AI_STUDIO_BROWSER_OBSERVATION' };
    const browserBytes = Buffer.from(JSON.stringify(browserProof));
    expect(() => validateGeminiQuotaConfig({ ...boundedConfig, proofSha256: createHash('sha256').update(browserBytes).digest('hex') }, browserBytes)).toThrow();
  });

  it('meters both calls, reserves countTokens input plus output ceiling, and logs no key or prompt body', async () => {
    const rows: GeminiQuotaJournalRow[] = [];
    const quota = guard(rows);
    const original = vi.fn()
      .mockResolvedValueOnce(fetchResponse({ totalTokens: 100 }))
      .mockResolvedValueOnce(fetchResponse({ usageMetadata: {
        promptTokenCount: 98, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 3, totalTokenCount: 111,
      } }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      const req = payload();
      const headers = { 'x-goog-api-key': 'do-not-log-this' };
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', {
        method: 'POST', headers, body: req.count,
      });
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method: 'POST', headers, body: req.generate,
      });
    } finally { restore(); }
    expect(quota.snapshot()).toMatchObject({ requests: 2, decisions: 1, usedTokens: 111, reservedTokens: 0, halted: false });
    expect(rows.some(row => row.event === 'RESERVE' && row.phase === 'generateContent' && row.reservedTokens === 1124)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('do-not-log-this');
    expect(JSON.stringify(rows)).not.toContain('fixture');
  });

  it('passes unrelated fetches but halts on an unapproved Gemini model or endpoint', async () => {
    const quota = guard();
    const original = vi.fn(async () => fetchResponse({ ok: true }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      await fetch('https://example.test/health');
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'))
        .rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(original).toHaveBeenCalledTimes(1);
    expect(quota.snapshot().halted).toBe(true);
  });

  it('halts durably on provider failure and restores the halt without another dispatch', async () => {
    const rows: GeminiQuotaJournalRow[] = [];
    const quota = guard(rows);
    const original = vi.fn(async () => fetchResponse({ error: 'redacted' }, 503));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', {
        method: 'POST', body: payload().count,
      });
    } finally { restore(); }
    expect(quota.snapshot().halted).toBe(true);
    const restored = guard(rows);
    restored.restore(rows);
    const second = vi.fn(async () => fetchResponse({ totalTokens: 1 }));
    const restoreSecond = installGeminiQuotaGuard(restored, second as typeof fetch);
    try {
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', {
        method: 'POST', body: payload().count,
      })).rejects.toThrow(/Gemini quota/);
    } finally { restoreSecond(); }
    expect(second).not.toHaveBeenCalled();
  });

  it('restores an interrupted countTokens/generation pair as halted without refunding its request', async () => {
    const rows: GeminiQuotaJournalRow[] = [];
    const quota = guard(rows);
    const original = vi.fn(async () => fetchResponse({ totalTokens: 100 }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', {
        method: 'POST', body: payload().count,
      });
    } finally { restore(); }
    const resumed = guard(rows); resumed.restore(rows);
    expect(resumed.snapshot()).toMatchObject({ requests: 1, active: true, halted: true, haltReason: 'INTERRUPTED_PROVIDER_REQUEST' });
  });

  it('halts at the RPM headroom before dispatching the generation request', async () => {
    const limited = new GeminiQuotaGuard({ ...config, rpm: 1 }, proof);
    const original = vi.fn(async () => fetchResponse({ totalTokens: 100 }));
    const restore = installGeminiQuotaGuard(limited, original as typeof fetch);
    try {
      const req = payload();
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', { method: 'POST', body: req.count });
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method: 'POST', body: req.generate,
      })).rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(original).toHaveBeenCalledTimes(1);
    expect(limited.snapshot()).toMatchObject({ halted: true, haltReason: 'LOCAL_QUOTA_DENIAL', requests: 1 });
  });

  it('does not dispatch when the durable reservation journal fails', async () => {
    const quota = new GeminiQuotaGuard(config, proof, { writeJournal: async () => { throw new Error('disk unavailable'); } });
    const original = vi.fn(async () => fetchResponse({ totalTokens: 100 }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', {
        method: 'POST', body: payload().count,
      })).rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(original).not.toHaveBeenCalled();
    expect(quota.snapshot()).toMatchObject({ halted: true, haltReason: 'JOURNAL_FAILURE' });
  });

  it('halts as UNKNOWN when generation usage is malformed or exceeds the reserved count', async () => {
    const quota = guard();
    const original = vi.fn()
      .mockResolvedValueOnce(fetchResponse({ totalTokens: 100 }))
      .mockResolvedValueOnce(fetchResponse({ usageMetadata: {
        promptTokenCount: 99, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 0, totalTokenCount: 999,
      } }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      const req = payload();
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', { method: 'POST', body: req.count });
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method: 'POST', body: req.generate,
      })).rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(quota.snapshot()).toMatchObject({ halted: true, haltReason: 'UNKNOWN_USAGE', reservedTokens: 1124 });
  });

  it('halts as UNKNOWN when actual Gemini usage exceeds the count plus output reservation', async () => {
    const quota = guard();
    const original = vi.fn()
      .mockResolvedValueOnce(fetchResponse({ totalTokens: 100 }))
      .mockResolvedValueOnce(fetchResponse({ usageMetadata: {
        promptTokenCount: 100, toolUsePromptTokenCount: 0, candidatesTokenCount: 1025, thoughtsTokenCount: 0, totalTokenCount: 1125,
      } }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      const req = payload();
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', { method: 'POST', body: req.count });
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method: 'POST', body: req.generate,
      })).rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(quota.snapshot()).toMatchObject({ halted: true, haltReason: 'UNKNOWN_USAGE', reservedTokens: 1124 });
  });

  it('settles when generation input is slightly above countTokens but within the held reservation', async () => {
    const rows: GeminiQuotaJournalRow[] = [];
    const quota = guard(rows);
    const original = vi.fn()
      .mockResolvedValueOnce(fetchResponse({ totalTokens: 100 }))
      .mockResolvedValueOnce(fetchResponse({ usageMetadata: {
        promptTokenCount: 99, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 0, totalTokenCount: 109,
      } }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      const req = payload();
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', { method: 'POST', body: req.count });
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', { method: 'POST', body: req.generate });
    } finally { restore(); }
    expect(quota.snapshot()).toMatchObject({ requests: 2, decisions: 1, usedTokens: 109, reservedTokens: 0, halted: false });
    expect(rows).toContainEqual(expect.objectContaining({ event: 'SETTLE', phase: 'countTokens', countedTokens: 100 }));
    expect(rows).toContainEqual(expect.objectContaining({ event: 'SETTLE', phase: 'generateContent', actualInputTokens: 101, actualTokens: 109 }));
  });

  it('rejects a generation request that does not match its countTokens request', async () => {
    const quota = guard();
    const original = vi.fn(async () => fetchResponse({ totalTokens: 100 }));
    const restore = installGeminiQuotaGuard(quota, original as typeof fetch);
    try {
      await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:countTokens', { method: 'POST', body: payload().count });
      await expect(fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent', {
        method: 'POST', body: payload().generate.replace('fixture', 'changed'),
      })).rejects.toThrow(/Gemini quota/);
    } finally { restore(); }
    expect(quota.snapshot().halted).toBe(true);
    expect(original).toHaveBeenCalledTimes(1);
  });

  it('exposes read-only quota state bound to the live ARMED process and exact proof/config hashes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'gemini-quota-state-'));
    try {
      await mkdir(join(directory, 'docs'), { recursive: true });
      const proofBytes = Buffer.from(JSON.stringify(proof));
      const configValue = { ...config, proofPath: 'docs/proof.json', logPath: 'docs/usage.jsonl' };
      const configBytes = Buffer.from(JSON.stringify(configValue));
      const configSha256 = createHash('sha256').update(configBytes).digest('hex');
      const proofSha256 = createHash('sha256').update(proofBytes).digest('hex');
      await writeFile(join(directory, 'docs/proof.json'), proofBytes);
      await writeFile(join(directory, 'quota.json'), configBytes);
      await writeFile(join(directory, 'docs/usage.jsonl.lock'), `${process.pid}\n`);
      await writeFile(join(directory, 'docs/usage.jsonl'), `${JSON.stringify({ event: 'ARMED', schemaVersion: 1,
        model: config.model, at: Date.now(), pid: process.pid, configSha256, proofSha256 })}\n`);
      const state = await readGeminiQuotaState('quota.json', directory);
      expect(state).toMatchObject({ ready: true, halted: false, active: false, headroomBasis: 'CURRENT_VERIFIED_REMAINING', headroomVerified: true, httpRequests: 0, generations: 0,
        remainingHTTP: 48, remainingGenerations: 24, configSha256, proofSha256, armedPid: process.pid });
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
