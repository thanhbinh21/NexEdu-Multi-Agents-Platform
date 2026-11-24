import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ResearchEvidenceV1, ResearchResultV1 } from '@lms/types';
import { canonicalHash, type ResearchStudyCapture } from '../../src/qualification/research-study-capture.js';
import {
  materializeStudyOutputs,
  researchStudyGoldFileSchema,
  scoreStudyOutputs,
  type MaterializedCaseOutput,
} from '../../src/qualification/research-study-replay.js';

const BASE_TIME = '2026-11-24T00:00:00Z';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function makeEvidence(id: string, excerpt: string, url = 'https://www.postgresql.org/docs/18/functions-json.html', version = '18'): ResearchEvidenceV1 {
  return {
    evidenceId: id,
    sourceKind: 'EXTERNAL',
    publisherKey: 'postgresql-docs',
    normalizedUrl: url,
    title: 'PostgreSQL Docs',
    locator: 'sec-1',
    retrievedAt: BASE_TIME,
    publishedAtOrVersion: version,
    contentHash: HASH_A,
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt,
    stale: false,
  };
}

function makeDraft(summary = 'Recommend opt1'): ResearchResultV1 {
  return {
    version: 1,
    status: 'COMPLETE',
    summary,
    findings: [],
    sources: [],
    conflicts: [],
    limitations: [],
    asOf: BASE_TIME,
  };
}

function makeCapture(
  caseId: string,
  packet: ResearchEvidenceV1[],
  assessment: ResearchStudyCapture['assessment'],
  proposedOptionId?: string,
  overrides: Partial<ResearchStudyCapture> = {},
): ResearchStudyCapture {
  const draft = makeDraft();
  return {
    version: 1,
    caseId,
    runId: `run-${caseId}`,
    armVariant: 'ASSESS',
    grantHash: HASH_A,
    actorAlias: 'actor-1',
    taskWorkflowEpoch: 1,
    inferenceWorkflowEpoch: 1,
    requestId: '11111111-1111-4111-8111-111111111111',
    attemptId: `att-${caseId}`,
    phase: 'SYNTH',
    sourcePolicyVersion: 'publisher-index-v1',
    projectAlias: 'proj-1',
    profileAlias: 'gemini-3.5-flash-lite:test-v1',
    status: 'SETTLED',
    schemaHash: HASH_A,
    promptHash: HASH_B,
    packet,
    packetHash: canonicalHash(packet),
    preValidateDraft: draft,
    preValidateDraftHash: canonicalHash(draft),
    assessment,
    ...(proposedOptionId ? { proposedOptionId } : {}),
    replayable: true,
    capturedAt: BASE_TIME,
    ...overrides,
  };
}

describe('WP4 reproducible replay CLI & adjudication scorer (synthetic)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const d of tempDirs.splice(0)) {
      await rm(d, { recursive: true, force: true });
    }
  });

  it('rejects ambiguous or malformed gold targets before scoring', () => {
    const base = {
      caseId: 'c-1',
      familyId: 'fam-1',
      cohort: 'CONTROLLED',
      cellGold: [],
    };
    expect(() => researchStudyGoldFileSchema.parse({
      version: 'ssrc-study-gold-v1',
      cases: [{ ...base, acceptableDecisions: [{ decision: 'RECOMMEND' }] }],
    })).toThrow();
    expect(() => researchStudyGoldFileSchema.parse({
      version: 'ssrc-study-gold-v1',
      cases: [
        { ...base, acceptableDecisions: [{ decision: 'DEFER' }] },
        { ...base, acceptableDecisions: [{ decision: 'DEFER' }] },
      ],
    })).toThrow();
    expect(() => researchStudyGoldFileSchema.parse({
      version: 'ssrc-study-gold-v1',
      cases: [{ ...base, acceptableDecisions: [{ decision: 'DEFER' }, { decision: 'DEFER' }] }],
    })).toThrow();
  });

  it('gold cannot influence decision or input order, and verifies outputs hash before reading gold', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-replay-'));
    tempDirs.push(dir);
    const capturesDir = path.join(dir, 'captures');
    const outDir = path.join(dir, 'out');
    const manifestPath = path.join(dir, 'manifest.json');
    const goldPath = path.join(dir, 'gold.json');

    const packet = [makeEvidence('ev-1', 'PostgreSQL 18 supports JSON_TABLE().')];
    await writeFile(manifestPath, JSON.stringify({
      version: 'ssrc-study-manifest-v1',
      frozenAt: BASE_TIME,
      sourcePolicyVersion: 'publisher-index-v1',
      cases: [
        {
          caseId: 'c-1',
          familyId: 'fam-1',
          variant: 'ASSESS',
          cohort: 'CONTROLLED',
          researchRequestId: '11111111-1111-4111-8111-111111111101',
          conversationId: '11111111-1111-4111-8111-111111111201',
          researchInputHash: HASH_A,
          asOf: BASE_TIME,
          sourcePolicyVersion: 'publisher-index-v1',
          options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
          criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
        },
      ],
    }));

    const cap = makeCapture('c-1', packet, [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'SUPPORTED', anchors: [{ evidenceId: 'ev-1', quote: 'PostgreSQL 18 supports JSON_TABLE().', relation: 'SUPPORTS' }] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
    ], 'opt1');

    await import('node:fs/promises').then((fs) => fs.mkdir(capturesDir, { recursive: true }));
    await writeFile(path.join(capturesDir, 'c-1.json'), JSON.stringify(cap));

    const manifestOut = await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    expect(manifestOut.eligibleCases).toBe(1);

    // Tampering with outputs.jsonl must cause scoreStudyOutputs to fail BEFORE using gold
    await writeFile(path.join(outDir, 'outputs.jsonl'), '{"tampered":true}\n');
    await writeFile(goldPath, JSON.stringify({
      version: 'ssrc-study-gold-v1',
      cases: [{ caseId: 'c-1', familyId: 'fam-1', cohort: 'CONTROLLED', acceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'opt1' }], cellGold: [] }],
    }));

    await expect(scoreStudyOutputs({ outDir, goldPath })).rejects.toThrow('OUTPUTS_HASH_MISMATCH_BEFORE_GOLD');
  });

  it('one family counts once, separates cohorts, counts paired losses and wrong recovery, excludes packet mismatch, and never converts UNKNOWN to correct defer', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-replay-full-'));
    tempDirs.push(dir);
    const capturesDir = path.join(dir, 'captures');
    const outDir = path.join(dir, 'out');
    const manifestPath = path.join(dir, 'manifest.json');
    const goldPath = path.join(dir, 'gold.json');
    await import('node:fs/promises').then((fs) => fs.mkdir(capturesDir, { recursive: true }));

    const evOk = makeEvidence('ev-ok', 'Opt2 supports criterion cleanly.');
    const manifestCases = [
      // Family 1 (NATURAL): 2 cases in same family -> must count as 1 family!
      // V defers (opt1 unsupported), S recovers opt2 (correct!)
      {
        caseId: 'nat-1a',
        familyId: 'fam-nat-1',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '11111111-1111-4111-8111-111111111101',
        conversationId: '11111111-1111-4111-8111-111111111201',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
      {
        caseId: 'nat-1b',
        familyId: 'fam-nat-1',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '11111111-1111-4111-8111-111111111102',
        conversationId: '11111111-1111-4111-8111-111111111202',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
      // Family 2 (NATURAL): V defers, S selects opt2 which is WRONG (newly wrong control)
      {
        caseId: 'nat-2',
        familyId: 'fam-nat-2',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '22222222-2222-4222-8222-222222222101',
        conversationId: '22222222-2222-4222-8222-222222222201',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
      // Family 3 (NATURAL): packet hash mismatch -> excluded with PACKET_HASH_MISMATCH
      {
        caseId: 'nat-3',
        familyId: 'fam-nat-3',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '33333333-3333-4333-8333-333333333101',
        conversationId: '33333333-3333-4333-8333-333333333201',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
      // Family 4 (NATURAL): UNKNOWN provider outcome -> excluded, NEVER converted to correct defer
      {
        caseId: 'nat-4',
        familyId: 'fam-nat-4',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '44444444-4444-4444-8444-444444444101',
        conversationId: '44444444-4444-4444-8444-444444444201',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
      // Family 5 (POST_SYNTH_PERTURBATION): must stay in separate cohort
      {
        caseId: 'pert-1',
        familyId: 'fam-pert-1',
        variant: 'ASSESS',
        cohort: 'POST_SYNTH_PERTURBATION',
        researchRequestId: '55555555-5555-4555-8555-555555555101',
        conversationId: '55555555-5555-4555-8555-555555555201',
        researchInputHash: HASH_A,
        asOf: BASE_TIME,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
        criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
      },
    ];

    await writeFile(manifestPath, JSON.stringify({
      version: 'ssrc-study-manifest-v1',
      frozenAt: BASE_TIME,
      sourcePolicyVersion: 'publisher-index-v1',
      cases: manifestCases,
    }));

    const nativeCase = {
      ...manifestCases[0],
      caseId: 'native-nat-1',
      variant: 'NATIVE',
      researchRequestId: '11111111-1111-4111-8111-111111111199',
      conversationId: '11111111-1111-4111-8111-111111111299',
    };
    const manifestWithNative = {
      version: 'ssrc-study-manifest-v1',
      frozenAt: BASE_TIME,
      sourcePolicyVersion: 'publisher-index-v1',
      cases: [...manifestCases, nativeCase],
    };
    await writeFile(manifestPath, JSON.stringify(manifestWithNative));

    await writeFile(path.join(capturesDir, 'nat-1a.json'), JSON.stringify(makeCapture('nat-1a', [evOk], [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'SUPPORTED', anchors: [{ evidenceId: 'ev-ok', quote: 'Opt2 supports criterion cleanly.', relation: 'SUPPORTS' }] },
    ], 'opt1')));

    const nativeCapturePath = path.join(capturesDir, 'native-nat-1.json');
    const nativeCapture = makeCapture('native-nat-1', [evOk], [], 'opt1', {
      armVariant: 'NATIVE',
      requestId: '11111111-1111-4111-8111-111111111199',
      profileAlias: 'gemini-3.5-flash-lite:test-v1',
    });
    await writeFile(nativeCapturePath, JSON.stringify(nativeCapture));

    await writeFile(path.join(capturesDir, 'nat-1b.json'), JSON.stringify(makeCapture('nat-1b', [evOk], [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'SUPPORTED', anchors: [{ evidenceId: 'ev-ok', quote: 'Opt2 supports criterion cleanly.', relation: 'SUPPORTS' }] },
    ], 'opt1')));

    await writeFile(path.join(capturesDir, 'nat-2.json'), JSON.stringify(makeCapture('nat-2', [evOk], [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'SUPPORTED', anchors: [{ evidenceId: 'ev-ok', quote: 'Opt2 supports criterion cleanly.', relation: 'SUPPORTS' }] },
    ], 'opt1')));

    await writeFile(path.join(capturesDir, 'nat-3.json'), JSON.stringify(makeCapture('nat-3', [evOk], [], 'opt1', {
      packetHash: HASH_B,
    })));

    await writeFile(path.join(capturesDir, 'nat-4.json'), JSON.stringify(makeCapture('nat-4', [evOk], [], 'opt1', {
      status: 'UNKNOWN',
    })));

    await writeFile(path.join(capturesDir, 'pert-1.json'), JSON.stringify(makeCapture('pert-1', [evOk], [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
    ], 'opt1')));

    await writeFile(goldPath, JSON.stringify({
      version: 'ssrc-study-gold-v1',
      cases: [
        {
          caseId: 'nat-1a',
          familyId: 'fam-nat-1',
          cohort: 'CONTROLLED',
          acceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'opt2' }],
          cellGold: [
            { optionId: 'opt1', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
            { optionId: 'opt2', criterionId: 'crit1', packetSupport: 'SUPPORTED', authoritativeTruth: 'SUPPORTED' },
          ],
        },
        {
          caseId: 'nat-1b',
          familyId: 'fam-nat-1',
          cohort: 'CONTROLLED',
          acceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'opt2' }],
          cellGold: [
            { optionId: 'opt1', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
            { optionId: 'opt2', criterionId: 'crit1', packetSupport: 'SUPPORTED', authoritativeTruth: 'SUPPORTED' },
          ],
        },
        {
          caseId: 'nat-2',
          familyId: 'fam-nat-2',
          cohort: 'CONTROLLED',
          acceptableDecisions: [{ decision: 'DEFER' }],
          cellGold: [
            { optionId: 'opt1', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
            { optionId: 'opt2', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'SUPPORTED' },
          ],
        },
        { caseId: 'nat-3', familyId: 'fam-nat-3', cohort: 'CONTROLLED', acceptableDecisions: [{ decision: 'DEFER' }], cellGold: [] },
        { caseId: 'nat-4', familyId: 'fam-nat-4', cohort: 'CONTROLLED', acceptableDecisions: [{ decision: 'DEFER' }], cellGold: [] },
        {
          caseId: 'pert-1',
          familyId: 'fam-pert-1',
          cohort: 'POST_SYNTH_PERTURBATION',
          acceptableDecisions: [{ decision: 'DEFER' }],
          cellGold: [
            { optionId: 'opt1', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
            { optionId: 'opt2', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
          ],
        },
      ],
    }));

    const outManifest = await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    expect(outManifest.totalCases).toBe(6);
    expect(outManifest.eligibleCases).toBe(4);
    expect(outManifest.excludedCases).toBe(2);

    const rows: MaterializedCaseOutput[] = (await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8'))
      .trim().split('\n').map((l) => JSON.parse(l));
    expect(rows.find((r) => r.caseId === 'nat-3')?.exclusionReason).toBe('PACKET_HASH_MISMATCH');
    expect(rows.find((r) => r.caseId === 'nat-4')?.exclusionReason).toBe('PROVIDER_UNKNOWN');
    // Without a NATIVE partner in manifest/captures, B0 must NOT fall back to ASSESS draft
    const nat1aRow = rows.find((r) => r.caseId === 'nat-1a')!;
    expect(nat1aRow.B0).toMatchObject({ decision: 'RECOMMEND', optionId: 'opt1' });
    const pertRow = rows.find((r) => r.caseId === 'pert-1')!;
    expect(pertRow.S?.decision).toBe('DEFER');
    expect(pertRow.S?.optionId).toBeUndefined();

    const summary = await scoreStudyOutputs({ outDir, goldPath });
    const nat = summary.byCohort.CONTROLLED!;
    // 4 families in NATURAL (nat-1a & nat-1b share fam-nat-1), 2 eligible (fam-nat-1, fam-nat-2), 2 excluded (fam-nat-3, fam-nat-4)
    expect(nat.denominators.intentionToEvaluateFamilies).toBe(4);
    expect(nat.denominators.conditionalOnCaptureFamilies).toBe(2);
    expect(nat.arms.S.familyCount).toBe(4);
    expect(nat.arms.S.eligibleFamilies).toBe(2);
    expect(nat.arms.S.excludedFamilies).toBe(2);
    // B0 is paired only to the matching NATIVE manifest case in fam-nat-1.
    expect(nat.arms.B0.eligibleFamilies).toBe(1);
    // UNKNOWN (nat-4) is excluded, never counted as correctDeferCount
    expect(nat.arms.S.correctDeferCount).toBe(0);
    // Control check: 1 recoveredCorrect (fam-nat-1) AND 1 newlyWrong (fam-nat-2)
    expect(nat.paired.S_minus_V.recoveredCorrect).toBe(1);
    expect(nat.paired.S_minus_V.newlyWrong).toBe(1);
    expect(nat.paired.S_minus_B0.pairedEligibleFamilies).toBe(1);
    expect(nat.paired.S_minus_B0.unsupportedReductionPp).toBe(100);
    expect(nat.paired.S_minus_B0.correctDropPp).toBe(-100);
    // H1 cell-level metrics computed from cellGold
    expect(nat.h1.S.totalMandatoryCells).toBe(2);
    expect(nat.h1.S.rawMandatoryCellObservations).toBe(6);
    expect(nat.h1.S.falseSupportCount).toBeCloseTo(0.5);
    expect(nat.h1.S.falseSupportRate).toBeCloseTo(1 / 3);
    expect(nat.h1.S.supportedRecall).toBe(1);
    expect(nat.h1.S.macroF1).not.toBeNull();
    expect(nat.h1.authoritativeTruth.S.falseSupportRate).toBe(0);
    // Error audit classifies ASSESSMENT and OPERATIONAL boundaries
    expect(nat.errorAudit.some((e) => e.boundary === 'ASSESSMENT')).toBe(true);
    expect(nat.errorAudit.some((e) => e.boundary === 'OPERATIONAL')).toBe(true);

    const goldData = JSON.parse(await readFile(goldPath, 'utf8'));
    goldData.cases[0].familyId = 'wrong-family';
    await writeFile(goldPath, JSON.stringify(goldData));
    await expect(scoreStudyOutputs({ outDir, goldPath })).rejects.toThrow('GOLD_CASE_BINDING_MISMATCH');

    // Cohorts remain strictly separated
    expect(summary.byCohort.POST_SYNTH_PERTURBATION!.arms.S.familyCount).toBe(1);
    expect(summary.byCohort.POST_SYNTH_PERTURBATION!.arms.S.correctDeferCount).toBe(1);

    await writeFile(nativeCapturePath, JSON.stringify({ ...nativeCapture, projectAlias: 'different-project' }));
    await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    const mismatchedRows: MaterializedCaseOutput[] = (await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8'))
      .trim().split('\n').map((line) => JSON.parse(line));
    expect(mismatchedRows.find((row) => row.caseId === 'nat-1a')?.b0ExclusionReason).toBe('NATIVE_RUNTIME_BINDING_MISMATCH');

    const assessCapturePath = path.join(capturesDir, 'nat-1a.json');
    const mismatchedAssess = JSON.parse(await readFile(assessCapturePath, 'utf8'));
    await writeFile(assessCapturePath, JSON.stringify({ ...mismatchedAssess, armVariant: 'NATIVE' }));
    await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    const wrongArmRows: MaterializedCaseOutput[] = (await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8'))
      .trim().split('\n').map((line) => JSON.parse(line));
    expect(wrongArmRows.find((row) => row.caseId === 'nat-1a')?.exclusionReason).toBe('CAPTURE_VARIANT_MISMATCH');
  });

  it('uses the paired NATIVE committed result for B0', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-replay-terminal-b0-'));
    tempDirs.push(dir);
    const capturesDir = path.join(dir, 'captures');
    const outDir = path.join(dir, 'out');
    const manifestPath = path.join(dir, 'manifest.json');
    const goldPath = path.join(dir, 'gold.json');
    const packet = [makeEvidence('ev-1', 'MODEL QUOTE: PostgreSQL 18 supports this feature.')];
    const nativePacket = [makeEvidence('ev-native', 'Native packet supports opt2.')];
    const common = {
      familyId: 'fam-1',
      cohort: 'NATURAL',
      pairId: 'pair-1',
      logicalInputHash: HASH_A,
      asOf: BASE_TIME,
      sourcePolicyVersion: 'publisher-index-v1',
      options: [{ optionId: 'opt1', label: 'Opt 1' }, { optionId: 'opt2', label: 'Opt 2' }],
      criteria: [{ criterionId: 'crit1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
    };
    const cases = [
      { ...common, caseId: 'native-1', variant: 'NATIVE', researchRequestId: '11111111-1111-4111-8111-111111111101', conversationId: '11111111-1111-4111-8111-111111111201', researchInputHash: HASH_A },
      { ...common, caseId: 'assess-1', variant: 'ASSESS', researchRequestId: '11111111-1111-4111-8111-111111111102', conversationId: '11111111-1111-4111-8111-111111111202', researchInputHash: HASH_B },
    ];
    await writeFile(manifestPath, JSON.stringify({ version: 'ssrc-study-manifest-v1', frozenAt: BASE_TIME, sourcePolicyVersion: 'publisher-index-v1', cases }));
    await import('node:fs/promises').then((fs) => fs.mkdir(capturesDir, { recursive: true }));

    const nativeDraft = makeDraft('Recommend opt1');
    const nativeFinal = makeDraft('Recommend opt2');
    const assessDraft = makeDraft('Recommend opt1');
    const assessment = [
      { optionId: 'opt1', criterionId: 'crit1', verdict: 'SUPPORTED', anchors: [{ evidenceId: 'ev-1', quote: 'MODEL QUOTE: PostgreSQL 18 supports this feature.', relation: 'SUPPORTS' }] },
      { optionId: 'opt2', criterionId: 'crit1', verdict: 'INSUFFICIENT', anchors: [] },
    ];
    const writePair = async (studyCase: (typeof cases)[number], armVariant: 'NATIVE' | 'ASSESS', draft: ResearchResultV1, final: ResearchResultV1) => {
      const selectedPacket = armVariant === 'NATIVE' ? nativePacket : packet;
      const capture = makeCapture(studyCase.caseId, selectedPacket, armVariant === 'ASSESS' ? assessment : undefined, 'opt1', {
        armVariant,
        requestId: studyCase.researchRequestId,
        researchRequestId: studyCase.researchRequestId,
        researchInputHash: studyCase.researchInputHash,
        providerPhase: 'GENERATE',
        countAttemptId: '11111111-1111-4111-8111-111111111301',
        countPreparedHash: HASH_A,
        countPreparedBytes: 340,
        generatePreparedHash: HASH_B,
        generatePreparedBytes: 360,
        providerUsage: { inputTokens: 10, outputTokens: 20 },
        responseHash: HASH_B,
        ...(armVariant === 'ASSESS' ? { assessmentHash: canonicalHash(assessment) } : {}),
        captureExpiresAt: '2099-01-01T00:00:00Z',
        preValidateDraft: draft,
        preValidateDraftHash: canonicalHash(draft),
      });
      const runDir = path.join(capturesDir, studyCase.caseId, capture.runId);
      await import('node:fs/promises').then((fs) => fs.mkdir(runDir, { recursive: true }));
      await writeFile(path.join(runDir, `SYNTH_${capture.attemptId}.json`), JSON.stringify(capture));
      await writeFile(path.join(runDir, `TERMINAL_${studyCase.researchRequestId}.json`), JSON.stringify({
        version: 1,
        caseId: studyCase.caseId,
        runId: capture.runId,
        requestId: studyCase.researchRequestId,
        taskWorkflowEpoch: capture.taskWorkflowEpoch,
        inferenceWorkflowEpoch: capture.inferenceWorkflowEpoch,
        grantHash: capture.grantHash,
        captureExpiresAt: '2099-01-01T00:00:00Z',
        terminalStatus: 'COMPLETED',
        normalizedFinal: final,
        normalizedFinalHash: canonicalHash(final),
        publicResultHasNoStudyFields: true,
        recordedAt: BASE_TIME,
      }));
    };

    await writePair(cases[0]!, 'NATIVE', nativeDraft, nativeFinal);
    await writePair(cases[1]!, 'ASSESS', assessDraft, assessDraft);
    await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    const rows: MaterializedCaseOutput[] = (await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8'))
      .trim().split('\n').map((line) => JSON.parse(line));
    expect(rows[0]?.B0).toEqual({ decision: 'RECOMMEND', optionId: 'opt2' });
    expect(await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8')).not.toContain('MODEL QUOTE:');

    const goldCase = {
      caseId: 'assess-1', familyId: 'fam-1', cohort: 'NATURAL',
      packetHash: canonicalHash(packet),
      acceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'opt1' }],
      b0AcceptableDecisions: [{ decision: 'RECOMMEND', optionId: 'opt2' }],
      b0PacketHash: canonicalHash(nativePacket),
      b0ObservedDecision: { decision: 'RECOMMEND', optionId: 'opt2' },
      b0FinalHash: canonicalHash(nativeFinal),
      cellGold: [
        { optionId: 'opt1', criterionId: 'crit1', packetSupport: 'SUPPORTED', authoritativeTruth: 'SUPPORTED' },
        { optionId: 'opt2', criterionId: 'crit1', packetSupport: 'INSUFFICIENT', authoritativeTruth: 'INSUFFICIENT' },
      ],
    };
    await writeFile(goldPath, JSON.stringify({ version: 'ssrc-study-gold-v1', cases: [goldCase] }));
    const summary = await scoreStudyOutputs({ outDir, goldPath });
    const natural = summary.byCohort.NATURAL!;
    expect(natural.arms.B0.correctGroundedCount).toBe(1);
    expect(natural.paired.S_minus_B0.pairedEligibleFamilies).toBe(1);

    await writeFile(goldPath, JSON.stringify({ version: 'ssrc-study-gold-v1', cases: [{ ...goldCase, b0PacketHash: HASH_B }] }));
    const mismatchedB0Gold = await scoreStudyOutputs({ outDir, goldPath });
    const mismatchNatural = mismatchedB0Gold.byCohort.NATURAL!;
    expect(mismatchNatural.arms.S.eligibleFamilies).toBe(1);
    expect(mismatchNatural.arms.B0.eligibleFamilies).toBe(0);
    expect(mismatchNatural.denominators.missingnessByReason['B0:B0_GOLD_PACKET_HASH_MISMATCH']).toBe(1);

    await writeFile(path.join(capturesDir, 'assess-1', 'run-assess-1', 'malformed.json'), '{');
    await materializeStudyOutputs({ manifestPath, capturesDir, outDir });
    const malformedRows: MaterializedCaseOutput[] = (await readFile(path.join(outDir, 'outputs.jsonl'), 'utf8'))
      .trim().split('\n').map((line) => JSON.parse(line));
    expect(malformedRows[0]?.eligible).toBe(false);
    expect(malformedRows[0]?.exclusionReason).toBe('MALFORMED_CAPTURE_ARTIFACT');
  });
});
