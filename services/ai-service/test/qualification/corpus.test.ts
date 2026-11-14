import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { assertQualificationAiDatabaseIdentity, assertQualificationAiRuntimeTarget, parseQualificationCorpus, qualificationCaseExitCode,
  requireQualificationCorpusApprovalBinding,
  runQualificationChildProcess, runQualificationCorpus } from '../../src/qualification/corpus.js';

const actorId = 'learner-cp0';
const authorizationRef = 'approved-corpus-1';
const consent = { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' };

function createCorpus(overrides: Record<string, unknown> = {}) {
  let sequence = 0;
  const usdAccountingBasis = overrides.usdAccountingBasis ?? 'GENERATION_LEDGER';
  const makeManifest = (scope: 'COMPANION_ONLY' | 'OPERATOR_ONLY') => {
    const runId = randomUUID();
    const requestIds = { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] as [string, string], operator: randomUUID() };
    const manifest: Record<string, any> = { version: 1, runId, authorizationRef, actorId, mode: 'LIVE', scope, requestIds,
      usdAccountingBasis,
      limits: { maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8,
        maxCompanionGenerationsPerTurn: scope === 'COMPANION_ONLY' ? 3 : 1 },
      allowance: { id: `child-${++sequence}`, maxPhysicalCalls: 12 } };
    if (scope === 'COMPANION_ONLY') {
      manifest.admissions = { conversation: { requestId: requestIds.conversationCreate, consent }, companion: [
        { requestId: requestIds.companion[0], expectedRevision: 1, text: 'Learn SQL' },
        { requestId: requestIds.companion[1], expectedRevision: 2, text: 'Explain that part' },
      ] };
    } else {
      manifest.operatorDialogue = { replies: [] };
      manifest.resources = { taskId: deriveAgentTaskId(actorId, requestIds.operator) };
      manifest.admissions = { operator: { requestId: requestIds.operator, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent } };
    }
    return manifest;
  };
  const cases = [
    ...Array.from({ length: 5 }, (_, index) => ({ caseIds: [`C${index * 2 + 1}`, `C${index * 2 + 2}`], manifest: makeManifest('COMPANION_ONLY') })),
    ...Array.from({ length: 10 }, (_, index) => ({ caseIds: [`O${index + 1}`], manifest: makeManifest('OPERATOR_ONLY') })),
  ];
  return parseQualificationCorpus(JSON.stringify({ campaignId: randomUUID(), authorizationRef, actorId,
    expiresAt: new Date(Date.now() + 60_000).toISOString(), maxPhysicalCalls: 180,
    maxInputTokens: 100_000, maxOutputTokens: 20_000, maxUsdMicros: 1_000_000, usdAccountingBasis,
    cases, ...overrides }));
}

function summaryFor(manifest: any, outcome = 'SUCCESS', settlement = 'SETTLED', physicalCalls = 2) {
  return { runId: manifest.runId, jobIds: [randomUUID()], requestIds: [randomUUID()],
    attemptIds: Array.from({ length: physicalCalls }, randomUUID), settlement, physicalCalls,
    inputTokens: physicalCalls ? 10 : 0, outputTokens: physicalCalls ? 2 : 0, usdMicros: physicalCalls ? 3 : 0,
    usdAccountingBasis: manifest.usdAccountingBasis, countCostUnreported: physicalCalls > 0,
    pendingOwnerOutcome: false, ownerEffectObserved: false, caseOutcome: outcome };
}

describe('qualification corpus', () => {
  it('rejects an AI child database URL mismatch before any corpus child can launch', () => {
    const target = { service: 'ai', connectionString: 'postgresql://verified-target/neondb' };
    const launched: string[] = [];
    expect(() => {
      assertQualificationAiRuntimeTarget(target, { DATABASE_URL_AI: 'postgresql://different-target/neondb' });
      launched.push('child');
    }).toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
    expect(launched).toEqual([]);
    expect(() => assertQualificationAiRuntimeTarget(target, { DATABASE_URL_AI: target.connectionString })).not.toThrow();
  });

  it('rejects a live Prisma database identity that differs from the verified Development target', () => {
    const target = { service: 'ai', connectionString: 'postgresql://verified-target/neondb', database: 'neondb', schema: 'public' };
    expect(() => assertQualificationAiDatabaseIdentity(target, { database: 'neondb', schema: 'public' })).not.toThrow();
    expect(() => assertQualificationAiDatabaseIdentity(target, { database: 'other', schema: 'public' }))
      .toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
    expect(() => assertQualificationAiDatabaseIdentity(target, undefined)).toThrow('AI_QUALIFICATION_DATABASE_TARGET_MISMATCH');
  });

  it('fails closed for --corpus until an approved G-L record can be bound to its locator', () => {
    expect(requireQualificationCorpusApprovalBinding).toThrow('G_L_APPROVAL_BINDING_REQUIRED');
  });

  it('returns exit zero for conclusively settled functional failures without relabeling them successful', () => {
    const manifest = createCorpus().cases[0].manifest;
    const functionalFailure = summaryFor(manifest, 'FUNCTIONAL_FAIL');
    expect(qualificationCaseExitCode(1, functionalFailure)).toBe(0);
    expect(functionalFailure.caseOutcome).toBe('FUNCTIONAL_FAIL');
    expect(qualificationCaseExitCode(1, { ...functionalFailure, settlement: 'UNRESOLVED' })).toBe(1);
    expect(qualificationCaseExitCode(1, { ...functionalFailure, pendingOwnerOutcome: true })).toBe(1);
    expect(qualificationCaseExitCode(1, { ...functionalFailure, usdMicros: null })).toBe(1);
    expect(qualificationCaseExitCode(1, summaryFor(manifest, 'SUCCESS'))).toBe(1);
  });

  it('validates the frozen five Companion pairs and ten Operator dialogues before execution', () => {
    const corpus = createCorpus();
    expect(createCorpus({ maxPhysicalCalls: 1_000 }).maxPhysicalCalls).toBe(1_000);
    expect(corpus.cases.map(entry => entry.caseIds)).toEqual([
      ['C1', 'C2'], ['C3', 'C4'], ['C5', 'C6'], ['C7', 'C8'], ['C9', 'C10'],
      ['O1'], ['O2'], ['O3'], ['O4'], ['O5'], ['O6'], ['O7'], ['O8'], ['O9'], ['O10'],
    ]);
    const invalid = createCorpus();
    const cases = [...invalid.cases];
    [cases[0], cases[1]] = [cases[1], cases[0]];
    expect(() => parseQualificationCorpus(JSON.stringify({ ...invalid, cases }))).toThrow('INVALID_AI_QUALIFICATION_CORPUS');
  });

  it('defaults USD accounting to ALL_PHASES and requires every child to carry the same basis', () => {
    const normalized = createCorpus();
    const raw = { ...normalized, usdAccountingBasis: undefined, cases: normalized.cases.map(entry => ({ ...entry,
      manifest: { ...entry.manifest, usdAccountingBasis: 'ALL_PHASES' } })) };
    expect(parseQualificationCorpus(JSON.stringify(raw)).usdAccountingBasis).toBe('ALL_PHASES');
  });

  it('binds corpus, child and summary to one explicit USD accounting basis', async () => {
    const invalid = createCorpus();
    const cases = invalid.cases.map((entry, index) => index === 4
      ? { ...entry, manifest: { ...entry.manifest, usdAccountingBasis: 'ALL_PHASES' } } : entry);
    expect(() => parseQualificationCorpus(JSON.stringify({ ...invalid, cases })))
      .toThrow('INVALID_AI_QUALIFICATION_CORPUS');

    const corpus = createCorpus({ usdAccountingBasis: 'ALL_PHASES' });
    const missingCountCost = await runQualificationCorpus(corpus, async manifest => ({ exitCode: 0,
      summary: { ...summaryFor(manifest), usdAccountingBasis: 'ALL_PHASES', usdMicros: null, countCostUnreported: true } }));
    expect(missingCountCost).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_SNAPSHOT_INCOMPLETE', usdMicros: null });
  });

  it('runs a settled successful case before launching the next one and aggregates exact IDs once', async () => {
    const corpus = createCorpus();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest) };
    });
    expect(launched).toHaveLength(15);
    expect(result.status).toBe('COMPLETED');
    expect(result).toMatchObject({ physicalCalls: 30, inputTokens: 150, outputTokens: 30, usdMicros: 45 });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
  });

  it('continues only an explicitly allowed settled functional failure and reports it separately', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, launched.length === 1 ? 'FUNCTIONAL_FAIL' : 'SUCCESS') };
    });
    expect(launched).toHaveLength(15);
    expect(result.status).toBe('COMPLETED_WITH_FAILURES');
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
  });

  it('stops after a NOT_SENT functional failure even when settled failures may continue', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, 'FUNCTIONAL_FAIL', 'NOT_SENT', 0) };
    });
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'FUNCTIONAL_FAILURE_NOT_SETTLED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('continues a settled provider-unavailable case only under its explicit corpus policy', async () => {
    const corpus = createCorpus({ continueOnProviderUnavailable: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, launched.length === 1 ? 'PROVIDER_UNAVAILABLE' : 'SUCCESS') };
    });
    expect(launched).toHaveLength(15);
    expect(result.status).toBe('COMPLETED_WITH_FAILURES');
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'PROVIDER_UNAVAILABLE' });
  });

  it('stops after a settled functional failure unless the corpus explicitly allows continuation', async () => {
    const corpus = createCorpus();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      return { exitCode: 0, summary: summaryFor(manifest, 'FUNCTIONAL_FAIL') };
    });
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'SETTLED_FUNCTIONAL_FAILURE' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'FUNCTIONAL_FAIL' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('never continues an unresolved central request even when both attempts were settled and failures may continue', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      const unresolvedC4 = launched.length === 2;
      return { exitCode: unresolvedC4 ? 1 : 0, summary: summaryFor(manifest,
        unresolvedC4 ? 'HARNESS_FAILURE' : 'SUCCESS', unresolvedC4 ? 'UNRESOLVED' : 'SETTLED') };
    });
    expect(launched).toHaveLength(2);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_UNRESOLVED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'HARNESS_FAILURE' });
    expect(result.cases[2]).toMatchObject({ caseIds: ['C5', 'C6'], status: 'NOT_RUN_AFTER_STOP' });
    expect(result.cases[5]).toMatchObject({ caseIds: ['O1'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('bounds each child by campaign remainder and stops before a case cannot run its minimum stages', async () => {
    const corpus = createCorpus({ maxPhysicalCalls: 4 });
    const launched: any[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest);
      return { exitCode: 0, summary: summaryFor(manifest, 'SUCCESS', 'SETTLED', 4) };
    });
    expect(launched).toHaveLength(1);
    expect(launched[0].limits.maxPhysicalCalls).toBe(4);
    expect(launched[0].allowance).toMatchObject({ maxPhysicalCalls: 4, maxInputTokens: 100_000,
      maxOutputTokens: 20_000, maxUsdMicros: 1_000_000 });
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'CAMPAIGN_CAP_INSUFFICIENT' });
  });

  it('stops on child process loss or a summary whose run identity does not match', async () => {
    const corpus = createCorpus();
    const lost = await runQualificationCorpus(corpus, async () => ({ exitCode: null }));
    expect(lost).toMatchObject({ status: 'STOPPED', stopReason: 'CHILD_PROCESS_LOST', physicalCalls: null,
      inputTokens: null, outputTokens: null, usdMicros: null });
    const mismatched = await runQualificationCorpus(corpus, async manifest => ({ exitCode: 0,
      summary: summaryFor({ ...manifest, runId: randomUUID() }) }));
    expect(mismatched).toMatchObject({ status: 'STOPPED', stopReason: 'SUMMARY_IDENTITY_MISMATCH' });
  });

  it('stops on a parent abort between children without restarting or launching another case', async () => {
    const corpus = createCorpus();
    const controller = new AbortController();
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      launched.push(manifest.runId);
      controller.abort();
      return { exitCode: 0, summary: summaryFor(manifest) };
    }, controller.signal);
    expect(launched).toHaveLength(1);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'PARENT_ABORTED' });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
  });

  it('lets an active child complete its graceful summary drain after abort', async () => {
    const corpus = createCorpus();
    const controller = new AbortController();
    const result = await runQualificationCorpus(corpus, async (manifest, signal) => {
      const summary = summaryFor(manifest);
      const line = JSON.stringify({ event: 'CASE_SUMMARY', ...summary });
      const helperUrl = new URL('../../src/qualification/stage-protocol.ts', import.meta.url).href;
      const script = `import { onQualificationParentDisconnect } from ${JSON.stringify(helperUrl)}; let finishing = false;
        const finish = () => { if (finishing) return; finishing = true; setTimeout(() => { process.stdout.write(${JSON.stringify(`${line}\n`)}); process.exit(0); }, 100); };
        process.on('SIGTERM', finish); onQualificationParentDisconnect(finish);
        setInterval(() => {}, 1000);`;
      const abortTimer = setTimeout(() => controller.abort(), 500);
      try { return await runQualificationChildProcess(process.execPath, ['-e', script], manifest, signal, process.env, 2_000); }
      finally { clearTimeout(abortTimer); }
    }, controller.signal);

    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'PARENT_ABORTED' });
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS', summary: { runId: corpus.cases[0].manifest.runId } });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
  });

  it('does not append an already summarized case twice when expiry occurs before the next launch', async () => {
    const corpus = createCorpus({ expiresAt: new Date(Date.now() + 120).toISOString() });
    const result = await runQualificationCorpus(corpus, async manifest => {
      await new Promise(resolve => setTimeout(resolve, 160));
      return { exitCode: 0, summary: summaryFor(manifest) };
    });
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED' });
    expect(result.cases.filter(entry => entry.caseIds.join(',') === 'C1,C2')).toHaveLength(1);
    expect(result.cases[0]).toMatchObject({ caseIds: ['C1', 'C2'], status: 'SUCCESS' });
    expect(result.cases[1]).toMatchObject({ caseIds: ['C3', 'C4'], status: 'NOT_RUN_AFTER_STOP' });
  });

  it('aborts an active child at campaign expiry and records the interrupted case as unresolved', async () => {
    const corpus = createCorpus({ expiresAt: new Date(Date.now() + 150).toISOString() });
    let sawAbort = false;
    const result = await runQualificationCorpus(corpus, (_manifest, signal) => new Promise(resolve => {
      const fallback = setTimeout(() => resolve({ exitCode: null }), 1_000);
      signal?.addEventListener('abort', () => { clearTimeout(fallback); sawAbort = true; resolve({ exitCode: null }); }, { once: true });
    }));
    expect(sawAbort).toBe(true);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'AUTHORIZATION_EXPIRED', physicalCalls: null });
    expect(result.cases[0].status).toBe('HARNESS_FAILURE');
    expect(result.cases[1].status).toBe('NOT_RUN_AFTER_STOP');
  });

  it('uses a real local child process and never launches C5 or O1 after the settled-attempt C4 UNKNOWN summary', async () => {
    const corpus = createCorpus({ continueOnSettledFunctionalFailure: true });
    const launched: string[] = [];
    const result = await runQualificationCorpus(corpus, async manifest => {
      const index = corpus.cases.findIndex(entry => entry.manifest.runId === manifest.runId);
      launched.push(corpus.cases[index].caseIds[0]);
      const stoppedAtC4 = index === 1;
      const summary = summaryFor(manifest, stoppedAtC4 ? 'HARNESS_FAILURE' : 'SUCCESS',
        stoppedAtC4 ? 'UNRESOLVED' : 'SETTLED');
      const line = JSON.stringify({ event: 'CASE_SUMMARY', ...summary });
      const script = `process.stdout.write(${JSON.stringify(`${line}\n`)}); process.exitCode = ${stoppedAtC4 ? 1 : 0};`;
      return runQualificationChildProcess(process.execPath, ['-e', script], manifest);
    });
    expect(launched).toEqual(['C1', 'C3']);
    expect(result).toMatchObject({ status: 'STOPPED', stopReason: 'ACCOUNTING_UNRESOLVED' });
    expect(result.cases.find(entry => entry.caseIds[0] === 'C5')?.status).toBe('NOT_RUN_AFTER_STOP');
    expect(result.cases.find(entry => entry.caseIds[0] === 'O1')?.status).toBe('NOT_RUN_AFTER_STOP');
  });

  it('stops an active child when only its supervisor process is terminated', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'ai-qualification-parent-loss-'));
    const counterPath = path.join(directory, 'decisions.txt');
    const stoppedPath = path.join(directory, 'stopped.txt');
    const exitedPath = path.join(directory, 'exited.txt');
    const connectedPath = path.join(directory, 'connected.txt');
    const heartbeatPath = path.join(directory, 'parent.heartbeat');
    const pidPath = path.join(directory, 'child-pid.txt');
    const helperUrl = new URL('../../src/qualification/stage-protocol.ts', import.meta.url).href;
    const childCode = `import { onQualificationParentDisconnect } from ${JSON.stringify(helperUrl)};
      import { writeFileSync } from 'node:fs';
      writeFileSync(${JSON.stringify(connectedPath)}, String(Boolean(process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE)));
      let decisions = 0;
      const timer = setInterval(() => { decisions++; writeFileSync(${JSON.stringify(counterPath)}, String(decisions)); }, 25);
      onQualificationParentDisconnect(() => { clearInterval(timer); writeFileSync(${JSON.stringify(stoppedPath)}, String(decisions)); process.exit(0); });
      process.on('exit', () => writeFileSync(${JSON.stringify(exitedPath)}, String(decisions)));`;
    const supervisorCode = `import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
      let heartbeatSequence = 0;
      writeFileSync(${JSON.stringify(heartbeatPath)}, '0'.repeat(16));
      const child = spawn(process.execPath, ['--input-type=module', '-e', ${JSON.stringify(childCode)}],
        { detached: true, stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true,
          env: { ...process.env, NEXEDU_AI_QUALIFICATION_PARENT_PID: String(process.pid),
            NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE: ${JSON.stringify(heartbeatPath)} } });
      writeFileSync(${JSON.stringify(pidPath)}, String(child.pid));
      setInterval(() => writeFileSync(${JSON.stringify(heartbeatPath)}, String(++heartbeatSequence).padStart(16, '0'), { flag: 'r+' }), 250);
      setInterval(() => {}, 1000);`;
    const supervisor = spawn(process.execPath, ['--input-type=module', '-e', supervisorCode],
      { stdio: 'inherit', windowsHide: true });
    const supervisorExit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(resolve =>
      supervisor.once('exit', (code, signal) => resolve({ code, signal })));
    const waitUntil = async (predicate: () => Promise<boolean>, timeoutMs = 5_000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await predicate()) return true;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      return false;
    };
    try {
      expect(await waitUntil(async () => Number(await readFile(counterPath, 'utf8').catch(() => '0')) >= 1)).toBe(true);
      expect(await readFile(connectedPath, 'utf8')).toBe('true');
      await new Promise(resolve => setTimeout(resolve, 2_250));
      expect(await readFile(stoppedPath, 'utf8').catch(() => '')).toBe('');
      supervisor.kill('SIGKILL');
      const exit = await Promise.race([supervisorExit, new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 5_000))]);
      expect(exit).toBeDefined();
      const exited = await waitUntil(async () => Boolean(await readFile(exitedPath, 'utf8').catch(() => '')), 5_000);
      expect(exited, JSON.stringify(exit)).toBe(true);
      const countAtStop = await readFile(stoppedPath, 'utf8');
      await new Promise(resolve => setTimeout(resolve, 100));
      expect(await readFile(counterPath, 'utf8')).toBe(countAtStop);
      expect(await readFile(exitedPath, 'utf8')).toBe(countAtStop);
    } finally {
      supervisor.kill('SIGTERM');
      const childPid = Number(await readFile(pidPath, 'utf8').catch(() => '0'));
      if (childPid > 0 && !await readFile(exitedPath, 'utf8').catch(() => '')) {
        try { process.kill(childPid, 'SIGTERM'); } catch { /* The child already exited. */ }
      }
      await rm(directory, { recursive: true, force: true });
    }
  }, 15_000);
});
