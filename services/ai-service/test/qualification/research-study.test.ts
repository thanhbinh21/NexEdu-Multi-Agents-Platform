import { describe, expect, it } from 'vitest';
import type { ResearchEvidenceV1, ResearchResultV1 } from '@lms/types';
import {
  evaluateResearchStudy,
  parseResearchStudyCase,
  type ResearchCriterionAssessment,
} from '../../src/qualification/research-study.js';

const BASE_TIMESTAMP = '2026-11-24T00:00:00Z';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function makeEvidence(overrides: Partial<ResearchEvidenceV1> = {}): ResearchEvidenceV1 {
  return {
    evidenceId: 'ev-pg18-json',
    sourceKind: 'EXTERNAL',
    publisherKey: 'postgresql-docs',
    normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
    title: 'PostgreSQL 18 JSON Functions',
    locator: 'section-9.16',
    retrievedAt: BASE_TIMESTAMP,
    publishedAtOrVersion: '18',
    contentHash: HASH_A,
    rightsRef: 'POSTGRESQL_DOC_LICENSE',
    excerpt: 'PostgreSQL 18 supports SQL/JSON JSON_TABLE() queries natively in core SQL.',
    stale: false,
    ...overrides,
  };
}

function makeDraft(overrides: Partial<ResearchResultV1> = {}, candidateId = 'pg18'): ResearchResultV1 {
  return {
    version: 1,
    status: 'COMPLETE',
    summary: 'Recommend PostgreSQL 18 because it supports JSON_TABLE().',
    findings: [
      {
        findingId: 'f-1',
        questionId: 'q1',
        candidateId,
        claim: 'PostgreSQL 18 supports JSON_TABLE() natively.',
        status: 'SUPPORTED',
        evidenceIds: ['ev-pg18-json'],
        scopeOrVersion: '18',
      },
    ],
    sources: [
      {
        evidenceId: 'ev-pg18-json',
        publisherKey: 'postgresql-docs',
        title: 'PostgreSQL 18 JSON Functions',
        url: 'https://www.postgresql.org/docs/18/functions-json.html',
        retrievedAt: BASE_TIMESTAMP,
        publishedAtOrVersion: '18',
        rightsRef: 'POSTGRESQL_DOC_LICENSE',
      },
    ],
    conflicts: [],
    limitations: [],
    asOf: BASE_TIMESTAMP,
    ...overrides,
  };
}

function makeBaseCase(overrides: Record<string, unknown> = {}) {
  return parseResearchStudyCase({
    caseId: 'case-1',
    familyId: 'fam-1',
    variant: 'ASSESS',
    cohort: 'CONTROLLED',
    researchRequestId: '11111111-1111-4111-8111-111111111101',
    conversationId: '11111111-1111-4111-8111-111111111201',
    researchInputHash: HASH_A,
    asOf: BASE_TIMESTAMP,
    sourcePolicyVersion: 'publisher-index-v1',
    options: [
      { optionId: 'pg18', label: 'PostgreSQL 18' },
      { optionId: 'pg16', label: 'PostgreSQL 16' },
    ],
    criteria: [
      {
        criterionId: 'c1',
        statement: 'Supports JSON_TABLE() natively',
        inputAnchor: 'Must support JSON_TABLE()',
        role: 'MANDATORY',
        requiredVersion: '18',
      },
      {
        criterionId: 'c2',
        statement: 'Supports ACID transactions',
        inputAnchor: 'Must support ACID transactions',
        role: 'MANDATORY',
      },
    ],
    ...overrides,
  });
}

describe('WP1 criterion-level evidence verification & policy replay (synthetic)', () => {
  it('caps total criteria at the provider-off 3×3 study limit', () => {
    const criteria = ['c1', 'c2', 'c3', 'c4'].map((criterionId) => ({
      criterionId,
      statement: `Criterion ${criterionId}`,
      inputAnchor: `Requires ${criterionId}`,
      role: 'MANDATORY',
    }));
    expect(() => parseResearchStudyCase({
      caseId: 'case-over-cap',
      familyId: 'fam-over-cap',
      variant: 'ASSESS',
      cohort: 'CONTROLLED',
      researchRequestId: '11111111-1111-4111-8111-111111111101',
      conversationId: '11111111-1111-4111-8111-111111111201',
      researchInputHash: HASH_A,
      asOf: BASE_TIMESTAMP,
      sourcePolicyVersion: 'publisher-index-v1',
      options: [{ optionId: 'a', label: 'A' }, { optionId: 'b', label: 'B' }],
      criteria,
    })).toThrow();
  });

  it('requires evidence for every mandatory criterion', () => {
    const studyCase = makeBaseCase();
    const packet = [makeEvidence()];
    const assessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        anchors: [
          {
            evidenceId: 'ev-pg18-json',
            quote: 'PostgreSQL 18 supports SQL/JSON JSON_TABLE() queries natively',
            relation: 'SUPPORTS',
          },
        ],
      },
      // Missing c2 for pg18, and both cells for pg16 -> S and C must not recommend pg18
    ];

    const out = evaluateResearchStudy({
      studyCase,
      packet,
      draft: makeDraft(),
      assessment,
      proposedOptionId: 'pg18',
    });

    expect(out.V.decision).toBe('DEFER');
    expect(out.C.decision).toBe('DEFER');
    expect(out.S.decision).toBe('DEFER');
    expect(out.S.reason).toBe('INVALID_INPUT');
  });

  it('uses same candidate pool and tie break in C and S', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports ACID transactions',
          inputAnchor: 'Must support ACID',
          role: 'MANDATORY',
        },
      ],
    });
    const ev18 = makeEvidence({
      evidenceId: 'ev-18',
      excerpt: 'PostgreSQL 18 guarantees full ACID compliance.',
    });
    const ev16 = makeEvidence({
      evidenceId: 'ev-16',
      normalizedUrl: 'https://www.postgresql.org/docs/16/wal.html',
      publishedAtOrVersion: '16',
      contentHash: HASH_B,
      excerpt: 'PostgreSQL 16 guarantees full ACID compliance.',
    });
    const assessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        anchors: [{ evidenceId: 'ev-18', quote: 'PostgreSQL 18 guarantees full ACID compliance.', relation: 'SUPPORTS' }],
      },
      {
        optionId: 'pg16',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        anchors: [{ evidenceId: 'ev-16', quote: 'PostgreSQL 16 guarantees full ACID compliance.', relation: 'SUPPORTS' }],
      },
    ];

    // When proposedOptionId is pg16 (second in manifest), both C and S prioritize pg16 first
    const outProposed = evaluateResearchStudy({
      studyCase,
      packet: [ev18, ev16],
      draft: makeDraft({}, 'pg16'),
      assessment,
      proposedOptionId: 'pg16',
    });
    expect(outProposed.V).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg16', reason: 'KEEP' });
    expect(outProposed.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg16', reason: 'KEEP' });
    expect(outProposed.S).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg16', reason: 'KEEP' });

    // When proposedOptionId is missing/unmapped, V defers UNCLEAR while C and S use frozen manifest order (pg18)
    const outUnmapped = evaluateResearchStudy({
      studyCase,
      packet: [ev18, ev16],
      draft: makeDraft(),
      assessment,
    });
    expect(outUnmapped.V).toMatchObject({ decision: 'DEFER', reason: 'UNCLEAR' });
    expect(outUnmapped.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', reason: 'RESELECT' });
    expect(outUnmapped.S).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', reason: 'RESELECT' });
  });

  it('does not trust a proposed option that is not the draft recommendation', () => {
    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const ev = makeEvidence({ excerpt: 'Both PostgreSQL versions support ACID transactions.' });
    const assessment: ResearchCriterionAssessment[] = ['pg18', 'pg16'].map((optionId) => ({
      optionId,
      criterionId: 'c1',
      verdict: 'SUPPORTED',
      anchors: [{ evidenceId: ev.evidenceId, quote: 'Both PostgreSQL versions support ACID transactions.', relation: 'SUPPORTS' }],
    }));

    const out = evaluateResearchStudy({
      studyCase,
      packet: [ev],
      draft: makeDraft(), // draft recommends pg18
      assessment,
      proposedOptionId: 'pg16',
      now: Date.parse(BASE_TIMESTAMP),
    });

    expect(out.V).toMatchObject({ decision: 'DEFER', reason: 'UNCLEAR', proposedOptionMapping: 'UNMAPPED' });
    expect(out.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', reason: 'RESELECT' });
    expect(out.S).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', reason: 'RESELECT' });
  });

  it('accepts a proposal that matches a supported draft finding when another candidate is also supported', () => {
    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const ev = makeEvidence({ excerpt: 'Both PostgreSQL versions support ACID transactions.' });
    const draft = makeDraft({}, 'pg16');
    const assessment: ResearchCriterionAssessment[] = ['pg18', 'pg16'].map((optionId) => ({
      optionId,
      criterionId: 'c1',
      verdict: 'SUPPORTED',
      anchors: [{ evidenceId: ev.evidenceId, quote: 'Both PostgreSQL versions support ACID transactions.', relation: 'SUPPORTS' }],
    }));

    const out = evaluateResearchStudy({ studyCase, packet: [ev], draft, assessment, proposedOptionId: 'pg16', now: Date.parse(BASE_TIMESTAMP) });

    expect(out.V).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg16', reason: 'KEEP' });
  });

  it('does not claim no feasible option when V checked only a contradicted proposal', () => {
    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const ev = makeEvidence({ excerpt: 'PostgreSQL 18 does not support ACID transactions.' });
    const assessment: ResearchCriterionAssessment[] = [
      { optionId: 'pg18', criterionId: 'c1', verdict: 'CONTRADICTED', anchors: [{ evidenceId: ev.evidenceId, quote: 'PostgreSQL 18 does not support ACID transactions.', relation: 'CONTRADICTS' }] },
      { optionId: 'pg16', criterionId: 'c1', verdict: 'SUPPORTED', anchors: [{ evidenceId: ev.evidenceId, quote: 'PostgreSQL 18 does not support ACID transactions.', relation: 'SUPPORTS' }] },
    ];

    const out = evaluateResearchStudy({ studyCase, packet: [ev], draft: makeDraft(), assessment, proposedOptionId: 'pg18', now: Date.parse(BASE_TIMESTAMP) });

    expect(out.V).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });
    expect(out.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg16' });
  });

  it('rejects duplicate evidence IDs in the packet instead of selecting one copy', () => {
    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const evidence = makeEvidence({ excerpt: 'PostgreSQL 18 supports ACID transactions.' });
    const assessment: ResearchCriterionAssessment[] = [
      { optionId: 'pg18', criterionId: 'c1', verdict: 'SUPPORTED', anchors: [{ evidenceId: evidence.evidenceId, quote: evidence.excerpt!, relation: 'SUPPORTS' }] },
      { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
    ];

    const out = evaluateResearchStudy({ studyCase, packet: [evidence, { ...evidence, excerpt: 'A conflicting replacement for the same ID.' }], draft: makeDraft(), assessment, proposedOptionId: 'pg18', now: Date.parse(BASE_TIMESTAMP) });

    expect(out.C).toMatchObject({ decision: 'DEFER', reason: 'INVALID_INPUT' });
    expect(out.S).toMatchObject({ decision: 'DEFER', reason: 'INVALID_INPUT' });
  });

  it('does not emit a C fact for a quote absent from the referenced evidence', () => {
    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const evidence = makeEvidence({ excerpt: 'PostgreSQL 18 supports ACID transactions.' });
    const assessment: ResearchCriterionAssessment[] = [
      { optionId: 'pg18', criterionId: 'c1', verdict: 'SUPPORTED', anchors: [{ evidenceId: evidence.evidenceId, quote: 'PostgreSQL 18 guarantees every transaction.', relation: 'SUPPORTS' }] },
      { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
    ];

    const out = evaluateResearchStudy({ studyCase, packet: [evidence], draft: makeDraft(), assessment, proposedOptionId: 'pg18', now: Date.parse(BASE_TIMESTAMP) });

    expect(out.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18' });
    expect(out.C.facts).toEqual([]);
  });

  it('uses case time by default so identical replay inputs stay stable', () => {
    const studyCase = makeBaseCase({
      asOf: '2020-01-01T00:00:00Z',
      criteria: [{ criterionId: 'c1', statement: 'Supports ACID', inputAnchor: 'Must support ACID', role: 'MANDATORY' }],
    });
    const ev = makeEvidence({ rightsExpiry: '2020-02-01T00:00:00Z', excerpt: 'PostgreSQL 18 supports ACID transactions.' });
    const assessment: ResearchCriterionAssessment[] = [
      { optionId: 'pg18', criterionId: 'c1', verdict: 'SUPPORTED', anchors: [{ evidenceId: ev.evidenceId, quote: ev.excerpt!, relation: 'SUPPORTS' }] },
      { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
    ];

    const out = evaluateResearchStudy({ studyCase, packet: [ev], draft: makeDraft(), assessment, proposedOptionId: 'pg18' });

    expect(out.S).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18' });
  });

  it('S rejects wrong-version evidence with valid ID', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports JSON_TABLE() on PostgreSQL 18',
          inputAnchor: 'Require PostgreSQL 18',
          role: 'MANDATORY',
          requiredVersion: '18',
        },
      ],
    });
    // Evidence is valid ID in packet, but server metadata is PostgreSQL 16 (/docs/16/)
    const wrongVersionEv = makeEvidence({
      evidenceId: 'ev-pg16-doc',
      normalizedUrl: 'https://www.postgresql.org/docs/16/functions-json.html',
      publishedAtOrVersion: '16',
      excerpt: 'PostgreSQL documentation discusses JSON functions.',
    });
    const pg16Ev = makeEvidence({
      evidenceId: 'ev-pg16-other',
      normalizedUrl: 'https://www.postgresql.org/docs/16/release.html',
      publishedAtOrVersion: '16',
      excerpt: 'PostgreSQL 16 release notes.',
    });
    const assessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        anchors: [
          {
            evidenceId: 'ev-pg16-doc',
            quote: 'PostgreSQL documentation discusses JSON functions.',
            relation: 'SUPPORTS',
            // Model falsely claims version 18; server metadata must override!
            claimedVersion: '18',
          },
        ],
      },
      {
        optionId: 'pg16',
        criterionId: 'c1',
        verdict: 'INSUFFICIENT',
        anchors: [{ evidenceId: 'ev-pg16-other', quote: 'PostgreSQL 16 release notes.', relation: 'SUPPORTS' }],
      },
    ];

    const out = evaluateResearchStudy({
      studyCase,
      packet: [wrongVersionEv, pg16Ev],
      draft: makeDraft(),
      assessment,
      proposedOptionId: 'pg18',
    });

    // C trusts assessor verdict with valid ID -> RECOMMEND pg18
    expect(out.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18' });
    // S checks server version metadata (16 !== 18) -> DEFER
    expect(out.S).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });
    expect(out.V).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });
    const globalVersion = evaluateResearchStudy({
      studyCase: { ...studyCase, versionConstraint: '18' },
      packet: [wrongVersionEv, pg16Ev],
      draft: makeDraft(),
      assessment,
      proposedOptionId: 'pg18',
    });
    expect(globalVersion.C.cellAudit[0]?.effectiveVerdict).toBe('INSUFFICIENT');
    expect(globalVersion.S.cellAudit[0]?.effectiveVerdict).toBe('INSUFFICIENT');
  });

  it('does not treat absence as contradiction', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports JSON_TABLE()',
          inputAnchor: 'Must support JSON_TABLE()',
          role: 'MANDATORY',
        },
      ],
    });
    const assessment: ResearchCriterionAssessment[] = [
      { optionId: 'pg18', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
      { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
    ];

    const out = evaluateResearchStudy({
      studyCase,
      packet: [makeEvidence()],
      draft: makeDraft(),
      assessment,
      proposedOptionId: 'pg18',
    });

    // Absence of evidence is INSUFFICIENT, NEVER NO_FEASIBLE_OPTION
    expect(out.C).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });
    expect(out.S).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });

    // Only when all options have a proven CONTRADICTED cell does reason become NO_FEASIBLE_OPTION
    const contradictedEv = makeEvidence({
      evidenceId: 'ev-contra',
      excerpt: 'Neither option supports this legacy extension in core.',
    });
    const contradictedAssessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'CONTRADICTED',
        anchors: [{ evidenceId: 'ev-contra', quote: 'Neither option supports this legacy extension', relation: 'CONTRADICTS' }],
      },
      {
        optionId: 'pg16',
        criterionId: 'c1',
        verdict: 'CONTRADICTED',
        anchors: [{ evidenceId: 'ev-contra', quote: 'Neither option supports this legacy extension', relation: 'CONTRADICTS' }],
      },
    ];
    const outContra = evaluateResearchStudy({
      studyCase,
      packet: [contradictedEv],
      draft: makeDraft(),
      assessment: contradictedAssessment,
      proposedOptionId: 'pg18',
    });
    expect(outContra.S).toMatchObject({ decision: 'DEFER', reason: 'NO_FEASIBLE_OPTION' });
  });

  it('retains same-scope conflict', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports instant revocation',
          inputAnchor: 'Must support instant revocation',
          role: 'MANDATORY',
          requiredScope: 'postgresql-docs',
        },
      ],
    });
    const ev = makeEvidence({
      evidenceId: 'ev-conflict',
      excerpt: 'Mode A claims instant revocation; however Mode A cannot revoke tokens before expiry.',
    });
    const assessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        anchors: [
          { evidenceId: 'ev-conflict', quote: 'Mode A claims instant revocation', relation: 'SUPPORTS' },
          { evidenceId: 'ev-conflict', quote: 'Mode A cannot revoke tokens before expiry.', relation: 'CONTRADICTS' },
        ],
      },
      {
        optionId: 'pg16',
        criterionId: 'c1',
        verdict: 'INSUFFICIENT',
        anchors: [],
      },
    ];

    const out = evaluateResearchStudy({
      studyCase,
      packet: [ev],
      draft: makeDraft(),
      assessment,
      proposedOptionId: 'pg18',
    });

    expect(out.S.decision).toBe('DEFER');
    expect(out.S.reason).toBe('CONFLICT');
  });

  it('does not retain a withdrawn recommendation in the projection', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports JSON_TABLE()',
          inputAnchor: 'Must support JSON_TABLE()',
          role: 'MANDATORY',
          requiredVersion: '18',
        },
      ],
    });
    const draftWithStrongRec = makeDraft({
      summary: 'DEFINITELY USE pg18! Best choice for your app.',
    });
    const assessment: ResearchCriterionAssessment[] = [
      {
        optionId: 'pg18',
        criterionId: 'c1',
        verdict: 'SUPPORTED',
        // Quote does not exist in excerpt -> S rejects
        anchors: [{ evidenceId: 'ev-pg18-json', quote: 'Nonexistent quote', relation: 'SUPPORTS' }],
      },
      {
        optionId: 'pg16',
        criterionId: 'c1',
        verdict: 'INSUFFICIENT',
        anchors: [],
      },
    ];

    const out = evaluateResearchStudy({
      studyCase,
      packet: [makeEvidence()],
      draft: draftWithStrongRec,
      assessment,
      proposedOptionId: 'pg18',
    });

    expect(out.S.decision).toBe('DEFER');
    expect(out.S.optionId).toBeUndefined();
    expect(JSON.stringify(out.S.facts)).not.toContain('DEFINITELY USE pg18');
  });

  it('rejects unknown or duplicate cells and gold fields', () => {
    expect(() =>
      parseResearchStudyCase({
        caseId: 'case-gold-leak',
        familyId: 'fam-1',
        variant: 'ASSESS',
        cohort: 'CONTROLLED',
        researchRequestId: '11111111-1111-4111-8111-111111111101',
        conversationId: '11111111-1111-4111-8111-111111111201',
        researchInputHash: HASH_A,
        asOf: BASE_TIMESTAMP,
        sourcePolicyVersion: 'publisher-index-v1',
        options: [
          { optionId: 'pg18', label: 'PostgreSQL 18' },
          { optionId: 'pg16', label: 'PostgreSQL 16' },
        ],
        criteria: [
          { criterionId: 'c1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' },
        ],
        gold: { acceptableDecisions: [] },
      }),
    ).toThrow();

    const studyCase = makeBaseCase({
      criteria: [{ criterionId: 'c1', statement: 'S1', inputAnchor: 'A1', role: 'MANDATORY' }],
    });

    // Duplicate cell
    const dupOut = evaluateResearchStudy({
      studyCase,
      packet: [makeEvidence()],
      draft: makeDraft(),
      assessment: [
        { optionId: 'pg18', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
        { optionId: 'pg18', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
        { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
      ],
      proposedOptionId: 'pg18',
    });
    expect(dupOut.S).toMatchObject({ decision: 'DEFER', reason: 'INVALID_INPUT' });

    // Unknown optionId / criterionId
    const unknownOut = evaluateResearchStudy({
      studyCase,
      packet: [makeEvidence()],
      draft: makeDraft(),
      assessment: [
        { optionId: 'unknown-opt', criterionId: 'c1', verdict: 'SUPPORTED', anchors: [] },
        { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
      ],
      proposedOptionId: 'pg18',
    });
    expect(unknownOut.S).toMatchObject({ decision: 'DEFER', reason: 'INVALID_INPUT' });
  });

  it('retains explicit natural-pair identity separately from arm-specific request hashes', () => {
    const studyCase = makeBaseCase({ pairId: 'natural-pair-01', logicalInputHash: HASH_B });

    expect(studyCase).toMatchObject({ pairId: 'natural-pair-01', logicalInputHash: HASH_B });
    expect(studyCase.researchInputHash).toBe(HASH_A);
  });

  it('bounds natural cases to the capture-proven 3x3 total assessment matrix', () => {
    expect(() => makeBaseCase({
      cohort: 'NATURAL',
      criteria: [
        { criterionId: 'c1', statement: 'C1', inputAnchor: 'A1', role: 'MANDATORY' },
        { criterionId: 'c2', statement: 'C2', inputAnchor: 'A2', role: 'MANDATORY' },
        { criterionId: 'c3', statement: 'C3', inputAnchor: 'A3', role: 'MANDATORY' },
        { criterionId: 'c4', statement: 'C4', inputAnchor: 'A4', role: 'PREFERENCE' },
      ],
    })).toThrow();

    expect(() => makeBaseCase({
      cohort: 'CONTROLLED',
      criteria: [
        { criterionId: 'c1', statement: 'C1', inputAnchor: 'A1', role: 'MANDATORY' },
        { criterionId: 'c2', statement: 'C2', inputAnchor: 'A2', role: 'MANDATORY' },
        { criterionId: 'c3', statement: 'C3', inputAnchor: 'A3', role: 'MANDATORY' },
        { criterionId: 'c4', statement: 'C4', inputAnchor: 'A4', role: 'PREFERENCE' },
        { criterionId: 'c5', statement: 'C5', inputAnchor: 'A5', role: 'PREFERENCE' },
        { criterionId: 'c6', statement: 'C6', inputAnchor: 'A6', role: 'NOT_APPLICABLE' },
      ],
    })).not.toThrow();
  });

  it('ignores out-of-scope contradicting anchors, deduplicates identical copies, and populates Arm C exportable refs', () => {
    const studyCase = makeBaseCase({
      criteria: [
        {
          criterionId: 'c1',
          statement: 'Supports instant revocation',
          inputAnchor: 'Must support instant revocation',
          role: 'MANDATORY',
          requiredScope: 'security-session',
        },
      ],
    });
    const inScopeEv = makeEvidence({
      evidenceId: 'ev-owasp-session',
      publisherKey: 'owasp-cheatsheets',
      normalizedUrl: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
      rightsRef: 'OWASP_CC_BY_SA_4_0',
      excerpt: 'HttpOnly cookie sessions support immediate server-side revocation.',
    });
    const outOfScopeEv = makeEvidence({
      evidenceId: 'ev-pg-unrelated',
      publisherKey: 'postgresql-docs',
      normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
      contentHash: HASH_B,
      excerpt: 'PostgreSQL is not a session store and does not revoke JWTs.',
    });
    const duplicateCopyEv = makeEvidence({
      evidenceId: 'ev-owasp-copy',
      publisherKey: 'owasp-cheatsheets',
      normalizedUrl: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
      rightsRef: 'OWASP_CC_BY_SA_4_0',
      excerpt: 'HttpOnly cookie sessions support immediate server-side revocation.',
    });

    const out = evaluateResearchStudy({
      studyCase,
      packet: [inScopeEv, outOfScopeEv, duplicateCopyEv],
      draft: makeDraft(),
      assessment: [
        {
          optionId: 'pg18',
          criterionId: 'c1',
          verdict: 'CONFLICT',
          anchors: [
            { evidenceId: 'ev-owasp-session', quote: 'HttpOnly cookie sessions support immediate server-side revocation.', relation: 'SUPPORTS' },
            { evidenceId: 'ev-pg-unrelated', quote: 'does not revoke JWTs.', relation: 'CONTRADICTS' },
          ],
        },
        {
          optionId: 'pg16',
          criterionId: 'c1',
          verdict: 'SUPPORTED',
          anchors: [
            { evidenceId: 'ev-owasp-session', quote: 'HttpOnly cookie sessions support immediate server-side revocation.', relation: 'SUPPORTS' },
            { evidenceId: 'ev-owasp-copy', quote: 'HttpOnly cookie sessions support immediate server-side revocation.', relation: 'SUPPORTS' },
          ],
        },
      ],
      proposedOptionId: 'pg18',
    });

    // Out-of-scope contradiction is excluded -> pg18 remains SUPPORTED in S
    expect(out.S).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', reason: 'KEEP' });
    // Duplicate copy of identical (contentHash, startOffset, endOffset) for pg16 is deduplicated to 1 fact
    const pg16Facts = out.S.cellAudit.find((a) => a.optionId === 'pg16');
    expect(pg16Facts?.anchorAudits).toHaveLength(2);
    // Arm C populates selectedEvidenceIds even when verdict was SUPPORTED without S's span/version checks
    const outC = evaluateResearchStudy({
      studyCase,
      packet: [inScopeEv],
      draft: makeDraft(),
      assessment: [
        {
          optionId: 'pg18',
          criterionId: 'c1',
          verdict: 'SUPPORTED',
          anchors: [{ evidenceId: 'ev-owasp-session', quote: 'Non-verbatim paraphrase', relation: 'SUPPORTS' }],
        },
        { optionId: 'pg16', criterionId: 'c1', verdict: 'INSUFFICIENT', anchors: [] },
      ],
      proposedOptionId: 'pg18',
    });
    expect(outC.C).toMatchObject({ decision: 'RECOMMEND', optionId: 'pg18', selectedEvidenceIds: ['ev-owasp-session'], facts: [] });
    expect(outC.S).toMatchObject({ decision: 'DEFER', reason: 'INSUFFICIENT' });
  });
});
