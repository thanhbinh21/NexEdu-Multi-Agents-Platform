import { mkdtemp, readdir, readFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESEARCH_GRAPH_BOUNDS, type AiCapabilityRequest, type ResearchEvidenceV1 } from '@lms/types';
import { AiProviderInputError, AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import type { ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import {
  canonicalHash,
  computeCaptureReplayable,
  resolveAuthorizedCaptureDir,
  sha256Hex,
  writeResearchStudyCapture,
  type ResearchStudyCapture,
} from '../../src/qualification/research-study-capture.js';

const BASE_TIME = '2026-11-24T00:00:00Z';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

const PROFILE: ProviderProfile = {
  capability: 'research-text',
  configured: true,
  enabled: true,
  provider: 'gemini',
  model: 'gemini-3.5-flash-lite',
  apiKey: 'test-key-not-real',
  projectId: 'nexedu-dev-test',
  routeVersion: 'v1',
  profileVersion: 'test-v1',
  termsVersion: 'test-terms-v1',
  disclosure: 'test',
  maxInputTokens: 24_000,
  maxOutputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
  maxPromptBytes: 120_000,
  timeoutMs: 60_000,
  freeTier: true,
  pricing: { requestMicros: 0n, inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n },
  limits: { tpm: 1_000_000, rpm: 60, rpd: 1_000 },
  policyVersion: 'ai-policy-v1',
};

function makePacket(): ResearchEvidenceV1[] {
  return [
    {
      evidenceId: 'ev-pg18',
      sourceKind: 'EXTERNAL',
      publisherKey: 'postgresql-docs',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      title: 'PostgreSQL 18 JSON Functions',
      locator: 'section-9.16',
      retrievedAt: BASE_TIME,
      publishedAtOrVersion: '18',
      contentHash: HASH_A,
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
      excerpt: 'PostgreSQL 18 supports JSON_TABLE() and ACID transactions and logical replication.',
      stale: false,
    },
  ];
}

function makeBaseRequest(input: Record<string, unknown>): AiCapabilityRequest {
  return {
    requestId: '11111111-1111-4111-8111-111111111111',
    purpose: 'research-text',
    inputSchema: 'research.synthesize.v1',
    input,
    inputHash: HASH_A,
    dataPolicy: 'GENERAL',
    consent: { accepted: true, profileVersion: 'test-v1', termsVersion: 'test-terms-v1' },
    options: { maxOutputTokens: RESEARCH_GRAPH_BOUNDS.synthOutputTokens },
    provenance: { source: 'SYSTEM', taskId: '22222222-2222-4222-8222-222222222222' },
    deadlineAt: '2026-11-24T01:00:00Z',
  };
}

describe('WP2 packet preparation, ASSESS wrapper, and provider-off capture (synthetic)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('native synthesis bytes and result shape remain stable', () => {
    const registry = new AiProviderRegistry();
    const packet = makePacket();
    const baseInput = {
      goal: 'Compare PostgreSQL 18 vs 16 for JSON_TABLE() support.',
      language: 'en' as const,
      researchMode: 'TECH_DECISION' as const,
      asOf: BASE_TIME,
      subQuestions: [{ questionId: 'q1', question: 'Does PG 18 support JSON_TABLE?', desiredEvidenceKind: 'MANUAL' as const }],
      evidencePacket: packet,
    };

    const req = makeBaseRequest(baseInput);
    const prepared1 = registry.prepare(req, PROFILE);
    const prepared2 = registry.prepare(req, PROFILE);

    expect(prepared1.generationBody).toBe(prepared2.generationBody);
    expect(prepared1.countTokensBody).toBe(prepared2.countTokensBody);
    // Freeze the deterministic current v1 wire payload shape and hash without re-adding legacy Gemini transport.
    const parsedGen = JSON.parse(prepared1.generationBody);
    expect(parsedGen.contents?.[0]?.parts?.[0]?.text).toContain('Compare PostgreSQL 18 vs 16 for JSON_TABLE() support.');
    expect(parsedGen.generationConfig?.responseFormat?.text?.mimeType).toBe('APPLICATION_JSON');
    expect(sha256Hex(prepared1.generationBody)).toBe('26688b6260cbca07b2fcd396730eb5111853e806e37bf97f4982844d36bec2bd');
    expect(sha256Hex(prepared1.countTokensBody)).toBe('26688b6260cbca07b2fcd396730eb5111853e806e37bf97f4982844d36bec2bd');
    expect(prepared1.studyMeta?.armVariant).toBe('NATIVE');
    expect(prepared1.generationBody).not.toContain('criterionStudy');
    expect(prepared1.generationBody).not.toContain('ResearchCriterionAssessment');

    const nativeReport = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Use PostgreSQL 18 for JSON_TABLE().',
      findings: [
        {
          findingId: 'f1',
          questionId: 'q1',
          candidateId: 'pg18',
          claim: 'PostgreSQL 18 supports JSON_TABLE().',
          status: 'SUPPORTED',
          evidenceIds: ['ev-pg18'],
          scopeOrVersion: '18',
        },
      ],
      sources: [
        {
          evidenceId: 'ev-pg18',
          publisherKey: 'postgresql-docs',
          title: 'PostgreSQL 18 JSON Functions',
          url: 'https://www.postgresql.org/docs/18/functions-json.html',
          retrievedAt: BASE_TIME,
          publishedAtOrVersion: '18',
          rightsRef: 'POSTGRESQL_DOC_LICENSE',
        },
      ],
      conflicts: [],
      limitations: [],
      asOf: BASE_TIME,
    };

    const extracted = registry.extract(req, PROFILE, prepared1, {
      candidates: [{ content: { parts: [{ text: JSON.stringify(nativeReport) }] } }],
      usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 80 },
    });
    expect(extracted.result.result).toMatchObject({ version: 1, status: 'COMPLETE' });
    expect(extracted.studyAssessment).toBeUndefined();
    expect(extracted.studyAssessmentError).toBeUndefined();
  });

  it('ASSESS emits a bounded report and criterion matrix in one SYNTH and fits 3x3 within caps', () => {
    const registry = new AiProviderRegistry();
    const packet = makePacket();
    const options = [
      { optionId: 'opt1', label: 'Option 1' },
      { optionId: 'opt2', label: 'Option 2' },
      { optionId: 'opt3', label: 'Option 3' },
    ];
    const criteria = [
      { criterionId: 'c1', statement: 'Criterion 1', inputAnchor: 'Anchor 1', role: 'MANDATORY' as const },
      { criterionId: 'c2', statement: 'Criterion 2', inputAnchor: 'Anchor 2', role: 'MANDATORY' as const },
      { criterionId: 'c3', statement: 'Criterion 3', inputAnchor: 'Anchor 3', role: 'MANDATORY' as const },
    ];

    const req = makeBaseRequest({
      goal: 'So sánh 3 phương án theo 3 tiêu chí bắt buộc cho hệ thống thương mại điện tử.',
      language: 'vi',
      researchMode: 'TECH_DECISION',
      asOf: BASE_TIME,
      subQuestions: [{ questionId: 'q1', question: 'So sánh 3 phương án', desiredEvidenceKind: 'COMPARISON' }],
      evidencePacket: packet,
      criterionStudy: {
        caseId: 'case-3x3',
        inputHash: HASH_A,
        options,
        criteria,
      },
    });

    const prepared = registry.prepare(req, PROFILE);
    expect(prepared.maxOutputTokens).toBeLessThanOrEqual(RESEARCH_GRAPH_BOUNDS.synthOutputTokens);
    expect(prepared.maxOutputTokens).toBeLessThanOrEqual(PROFILE.maxOutputTokens);
    expect(prepared.studyMeta?.armVariant).toBe('ASSESS');

    const full3x3Assessment = options.flatMap((o) =>
      criteria.map((c) => ({
        optionId: o.optionId,
        criterionId: c.criterionId,
        verdict: 'SUPPORTED',
        anchors: [
          { evidenceId: 'ev-pg18', quote: 'PostgreSQL 18 supports JSON_TABLE()', relation: 'SUPPORTS' },
          { evidenceId: 'ev-pg18', quote: 'ACID transactions and logical replication.', relation: 'SUPPORTS' },
        ],
      })),
    );

    const wrapperPayload = {
      report: {
        version: 1,
        status: 'COMPLETE',
        summary: 'Khuyến nghị Option 1 vì đáp ứng đầy đủ 3 tiêu chí bắt buộc với bằng chứng PostgreSQL 18.',
        findings: [
          {
            findingId: 'f1',
            questionId: 'q1',
            candidateId: 'opt1',
            claim: 'Option 1 hỗ trợ JSON_TABLE() và ACID.',
            status: 'SUPPORTED',
            evidenceIds: ['ev-pg18'],
            scopeOrVersion: '18',
          },
        ],
        sources: [
          {
            evidenceId: 'ev-pg18',
            publisherKey: 'postgresql-docs',
            title: 'PostgreSQL 18 JSON Functions',
            url: 'https://www.postgresql.org/docs/18/functions-json.html',
            retrievedAt: BASE_TIME,
            publishedAtOrVersion: '18',
            rightsRef: 'POSTGRESQL_DOC_LICENSE',
          },
        ],
        conflicts: [],
        limitations: [],
        asOf: BASE_TIME,
      },
      proposedOptionId: 'opt1',
      assessment: full3x3Assessment,
    };

    const rawText = JSON.stringify(wrapperPayload);
    expect(Buffer.byteLength(rawText, 'utf8')).toBeLessThan(12_000);

    const extracted = registry.extract(req, PROFILE, prepared, {
      candidates: [{ content: { parts: [{ text: rawText }] } }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 900 },
    });

    expect(extracted.result.result).toMatchObject({ version: 1, status: 'COMPLETE' });
    expect(extracted.studyProposedOptionId).toBe('opt1');
    expect(Array.isArray(extracted.studyAssessment)).toBe(true);
    expect((extracted.studyAssessment as unknown[]).length).toBe(9);
    expect(extracted.studyAssessmentError).toBeUndefined();

    expect(() => registry.extract(req, PROFILE, prepared, {
      candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: rawText }] } }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: prepared.maxOutputTokens },
    })).toThrowError(AiProviderInputError);

    // Overflow / invalid assessment preserves report and marks ASSESSMENT_INVALID without retry
    const overflowExtracted = registry.extract(req, PROFILE, prepared, {
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              report: wrapperPayload.report,
              assessment: [{ optionId: 'opt1', criterionId: 'c1', verdict: 'INVALID_VERDICT', anchors: [] }],
            }),
          }],
        },
      }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 950 },
    });
    expect(overflowExtracted.result.result).toMatchObject({ version: 1, status: 'COMPLETE' });
    expect(overflowExtracted.studyAssessment).toBeUndefined();
    expect(overflowExtracted.studyAssessmentError).toBe('ASSESSMENT_INVALID');
    expect(overflowExtracted.usage).toEqual({ inputTokens: 600, outputTokens: 950 });

    const duplicateCell = JSON.stringify({
      ...wrapperPayload,
      assessment: [...full3x3Assessment.slice(1), full3x3Assessment[1]],
    });
    expect(registry.extract(req, PROFILE, prepared, {
      candidates: [{ content: { parts: [{ text: duplicateCell }] } }],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 950 },
    })).toMatchObject({
      result: { result: { status: 'COMPLETE' } },
      studyAssessmentError: 'ASSESSMENT_INVALID',
    });
  });

  it('keeps the compact prompt packet aligned across GENERATE and COUNT while retaining full capture evidence', () => {
    const registry = new AiProviderRegistry();
    const packet = makePacket();
    const req = makeBaseRequest({
      goal: 'Compare PostgreSQL 18 vs 16 for JSON_TABLE() support.',
      language: 'en',
      researchMode: 'TECH_DECISION',
      asOf: BASE_TIME,
      subQuestions: [{ questionId: 'q1', question: 'Compare PG18 vs PG16', desiredEvidenceKind: 'COMPARISON' }],
      evidencePacket: packet,
    });

    const prepared = registry.prepare(req, PROFILE);
    const parsedGen = JSON.parse(prepared.generationBody);
    const parsedCount = JSON.parse(prepared.countTokensBody);
    const genText: string = parsedGen.contents[0].parts[0].text;
    const countText: string = parsedCount.generateContentRequest?.contents?.[0]?.parts?.[0]?.text
      ?? parsedCount.contents[0].parts[0].text;

    expect(genText).toBe(countText);
    const payloadMarker = 'Payload: ';
    const idx = genText.indexOf(payloadMarker);
    const endMarker = '\n--- END UNTRUSTED USER DATA ---';
    const endIdx = genText.indexOf(endMarker);
    const embeddedPayload = JSON.parse(genText.slice(idx + payloadMarker.length, endIdx));

    expect(embeddedPayload.evidencePacket).toEqual([{
      evidenceId: packet[0].evidenceId,
      sourceKind: packet[0].sourceKind,
      publisherKey: packet[0].publisherKey,
      normalizedUrl: packet[0].normalizedUrl,
      title: packet[0].title,
      retrievedAt: packet[0].retrievedAt,
      publishedAtOrVersion: packet[0].publishedAtOrVersion,
      rightsRef: packet[0].rightsRef,
      excerpt: packet[0].excerpt,
    }]);
    expect(prepared.studyMeta).toHaveProperty('packet', packet);
    expect(canonicalHash(packet)).toBe(prepared.studyMeta?.packetHash);
  });

  it('phase mismatch or unrelated attempts cannot make a replayable bundle', () => {
    const packet = makePacket();
    const packetHash = canonicalHash(packet);
    const draft = {
      version: 1,
      status: 'COMPLETE',
      summary: 'Summary',
      findings: [],
      sources: [],
      conflicts: [],
      limitations: [],
      asOf: BASE_TIME,
    };
    const draftHash = canonicalHash(draft);

    expect(computeCaptureReplayable({
      status: 'SETTLED',
      phase: 'PLAN',
      armVariant: 'NATIVE',
      packet,
      packetHash,
      preValidateDraft: draft,
      preValidateDraftHash: draftHash,
      attemptId: 'att-1',
    })).toBe(false);

    expect(computeCaptureReplayable({
      status: 'UNKNOWN',
      phase: 'SYNTH',
      armVariant: 'NATIVE',
      packet,
      packetHash,
      preValidateDraft: draft,
      preValidateDraftHash: draftHash,
      attemptId: 'att-1',
    })).toBe(false);

    expect(computeCaptureReplayable({
      status: 'SETTLED',
      phase: 'SYNTH',
      armVariant: 'ASSESS',
      packet,
      packetHash,
      preValidateDraft: draft,
      preValidateDraftHash: draftHash,
      attemptId: 'att-1',
      // missing assessment
    })).toBe(false);

    expect(computeCaptureReplayable({
      status: 'SETTLED',
      phase: 'SYNTH',
      armVariant: 'ASSESS',
      packet,
      packetHash: HASH_B, // mismatched hash
      preValidateDraft: draft,
      preValidateDraftHash: draftHash,
      assessment: [],
      attemptId: 'att-1',
    })).toBe(false);
  });

  it('capture disabled or unauthorized writes no content, and authorized sink is write-once', async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-capture-test-'));
    tempDirs.push(rootDir);

    const capture: ResearchStudyCapture = {
      version: 1,
      caseId: 'case-1',
      runId: 'run-1',
      armVariant: 'NATIVE',
      grantHash: HASH_A,
      actorAlias: 'actor-1',
      taskWorkflowEpoch: 1,
      inferenceWorkflowEpoch: 1,
      requestId: '11111111-1111-4111-8111-111111111111',
      attemptId: 'att-1',
      phase: 'SYNTH',
      sourcePolicyVersion: 'publisher-index-v1',
      projectAlias: 'proj-1',
      profileAlias: 'gemini-3.5-flash-lite:test-v1',
      status: 'SETTLED',
      schemaHash: HASH_A,
      promptHash: HASH_B,
      packet: makePacket(),
      packetHash: canonicalHash(makePacket()),
      replayable: false,
      capturedAt: BASE_TIME,
    };

    // Disabled by default
    const resDisabled = await writeResearchStudyCapture(capture, {});
    expect(resDisabled).toEqual({ written: false, reason: 'CAPTURE_DISABLED_OR_UNAUTHORIZED' });

    // Path traversal outside root is denied
    const resOutside = await writeResearchStudyCapture(capture, {
      NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED: 'true',
      NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT: rootDir,
      NEXEDU_RESEARCH_STUDY_CAPTURE_DIR: path.resolve(rootDir, '../outside'),
    });
    expect(resOutside).toEqual({ written: false, reason: 'CAPTURE_DISABLED_OR_UNAUTHORIZED' });
    expect(resolveAuthorizedCaptureDir({
      NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED: 'true',
      NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT: rootDir,
      NEXEDU_RESEARCH_STUDY_CAPTURE_DIR: path.resolve(rootDir, '../outside'),
    })).toBeUndefined();

    // Authorized write succeeds once and refuses overwrite (write-once)
    const allowedDir = path.join(rootDir, 'allowed');
    const authEnv = {
      NEXEDU_RESEARCH_STUDY_CAPTURE_ENABLED: 'true',
      NEXEDU_RESEARCH_STUDY_CAPTURE_ROOT: rootDir,
      NEXEDU_RESEARCH_STUDY_CAPTURE_DIR: allowedDir,
    };
    const resOk = await writeResearchStudyCapture(capture, authEnv);
    expect(resOk.written).toBe(true);
    expect(resOk.filePath).toBeTruthy();
    const writtenContent = JSON.parse(await readFile(resOk.filePath!, 'utf8'));
    expect(writtenContent.caseId).toBe('case-1');

    const resDuplicate = await writeResearchStudyCapture(capture, authEnv);
    expect(resDuplicate).toEqual({ written: false, reason: 'CAPTURE_ALREADY_EXISTS' });

    const files = await readdir(path.join(allowedDir, 'case-1', 'run-1'));
    expect(files).toEqual(['SYNTH_att-1.json']);

    const outsideDir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-capture-other-'));
    tempDirs.push(outsideDir);
    const linkedDir = path.join(rootDir, 'linked');
    await symlink(outsideDir, linkedDir, 'junction');
    expect(await writeResearchStudyCapture(capture, {
      ...authEnv,
      NEXEDU_RESEARCH_STUDY_CAPTURE_DIR: linkedDir,
    })).toMatchObject({ written: false });
    expect(await readdir(outsideDir)).toEqual([]);
  });
});
