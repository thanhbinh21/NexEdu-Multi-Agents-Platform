import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  CriterionAssessmentInputError,
  type CriterionEvidenceVerifierInput,
  hashCriterionEvidencePacket,
  verifyCriterionAssessment,
} from '../../src/learning-research/criterion-evidence-verifier.js';

const asOf = '2026-12-03T00:00:00.000Z';
const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

function makeInput(overrides: Partial<CriterionEvidenceVerifierInput> = {}): CriterionEvidenceVerifierInput {
  const excerpt = 'PostgreSQL 18 supports JSON_TABLE for querying JSON data.';
  const input: CriterionEvidenceVerifierInput = {
    asOf,
    options: [{ id: 'pg18', productId: 'postgresql', release: '18' }, { id: 'pg17', productId: 'postgresql', release: '17' }],
    criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '18' } }],
    evidence: [{
      id: 'pg-doc', url: 'https://www.postgresql.org/docs/18/functions-json.html', excerpt,
      excerptHash: sha256(excerpt), rightsRef: 'POSTGRESQL_DOC_LICENSE', productId: 'postgresql', release: '18',
      metadataBasis: 'PINNED_URL',
      rightsRecord: {
        sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
        normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html',
        rightsRef: 'POSTGRESQL_DOC_LICENSE', rightsExpiry: '2027-01-01T00:00:00.000Z',
      },
    }],
    assessment: {
      draftTopOptionId: 'pg18',
      cells: [{ optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
        evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'SUPPORTS',
      }] }],
    },
    ...overrides,
  };
  const supplied = new Set(input.assessment.cells.map(cell => `${cell.optionId}\u0000${cell.criterionId}`));
  input.evidence = input.evidence.map(evidence => ({ ...evidence, excerptHash: sha256(evidence.excerpt) }));
  input.assessment.cells.push(...input.options.flatMap(option => input.criteria
    .filter(criterion => !supplied.has(`${option.id}\u0000${criterion.id}`))
    .map(criterion => ({ optionId: option.id, criterionId: criterion.id, rawVerdict: 'INSUFFICIENT' as const, anchors: [] }))));
  return input;
}

function makeReleaseEvidence(id: string, release: string) {
  const url = 'https://www.postgresql.org/docs/release/functions-json.html';
  const excerpt = `PostgreSQL 18 supports JSON_TABLE for querying JSON data. Product: postgresql; release: ${release}.`;
  return {
    id, url, excerpt, excerptHash: sha256(excerpt), rightsRef: 'POSTGRESQL_DOC_LICENSE',
    productId: 'postgresql', release, metadataBasis: 'REVIEWED_SNAPSHOT' as const,
    metadataSpan: { start: 0, end: excerpt.length },
    rightsRecord: { sourceKind: 'EXTERNAL' as const, publisherKey: 'postgresql-docs', normalizedUrl: url,
      rightsRef: 'POSTGRESQL_DOC_LICENSE', rightsExpiry: '2027-01-01T00:00:00.000Z' },
  };
}

describe('verifyCriterionAssessment', () => {
  it('keeps the original three-criterion limit outside Knowledge Analyst', () => {
    const input = makeInput({ criteria: ['a', 'b', 'c', 'd'].map(id => ({ id, text: id })) });
    expect(() => verifyCriterionAssessment(input)).toThrowError(expect.objectContaining({ reasonCode: 'MATRIX_TOO_LARGE' }));
  });

  it('requires an exact source span for explicit-statement metadata', () => {
    const input = makeInput();
    input.evidence[0]!.metadataBasis = 'EXPLICIT_STATEMENT';
    expect(verifyCriterionAssessment(input).cells[0]!.effectiveVerdict).toBe('INSUFFICIENT');
    (input.evidence[0] as any).metadataSpan = { start: 0, end: 13 };
    expect(verifyCriterionAssessment(input).cells[0]!.effectiveVerdict).toBe('SUPPORTED');
    (input.evidence[0] as any).metadataSpan = { start: 0, end: 9999 };
    expect(verifyCriterionAssessment(input).cells[0]!.effectiveVerdict).toBe('INSUFFICIENT');
  });
  it('requires every asserted identity field to be present in its pinned URL or exact source span', () => {
    const explicit = makeInput();
    explicit.evidence[0]!.metadataBasis = 'EXPLICIT_STATEMENT';
    explicit.evidence[0]!.metadataSpan = { start: 0, end: 'PostgreSQL'.length };
    const pinned = makeInput();
    pinned.options[0]!.productId = 'mysql';
    pinned.evidence[0]!.productId = 'mysql';
    const scope = makeInput();
    scope.criteria[0]!.applicability = { platform: 'linux' };
    scope.evidence[0]!.platform = 'linux';
    const reviewed = makeInput();
    reviewed.evidence[0]!.metadataBasis = 'REVIEWED_SNAPSHOT';

    for (const input of [explicit, pinned, scope, reviewed]) {
      expect(verifyCriterionAssessment(input).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
        guard: 'P_opt', status: 'FAIL', reasonCodes: ['IDENTITY_METADATA_UNTRUSTED'],
      }));
    }
  });
  it('preserves packet and assessment hashes through JSON journal serialization', () => {
    const input = makeInput();
    input.assessment.draftTopOptionId = undefined;
    input.evidence[0]!.platform = undefined;
    const reloaded = JSON.parse(JSON.stringify(input));
    expect(hashCriterionEvidencePacket(input)).toBe(hashCriterionEvidencePacket(reloaded));
    expect(verifyCriterionAssessment(input).assessmentHash).toBe(verifyCriterionAssessment(reloaded).assessmentHash);
  });
  it('rejects malformed nested applicability, locator, rights expiry, empty quotes and unsafe IDs', () => {
    const malformed = [
      (input: any) => { input.criteria[0].applicability = []; },
      (input: any) => { input.criteria[0].applicability = { unknownScope: 'linux' }; },
      (input: any) => { input.assessment.cells[0].anchors[0].locator = false; },
      (input: any) => { input.evidence[0].rightsRecord.rightsExpiry = false; },
      (input: any) => { input.assessment.cells[0].anchors[0].quote = ''; },
      (input: any) => { input.options[0].id = 'pg\u0000other'; },
    ];
    for (const mutate of malformed) {
      const input = makeInput();
      mutate(input);
      expect(() => verifyCriterionAssessment(input)).toThrow(CriterionAssessmentInputError);
    }
  });
  it('hashes the exact packet projection even when a builder object carries evaluation fields', () => {
    const input = makeInput();
    const packet = { options: input.options, criteria: input.criteria, evidence: input.evidence };
    const builtPacket = { ...packet, asOf: input.asOf };
    expect(hashCriterionEvidencePacket(builtPacket)).toBe(hashCriterionEvidencePacket(packet));
    expect(verifyCriterionAssessment({ ...input, packetHash: hashCriterionEvidencePacket(builtPacket) }).decision.type).toBe('RECOMMEND');
  });
  it('recommends a fully supported draft option and returns structured passing audits', () => {
    const result = verifyCriterionAssessment(makeInput());

    expect(result.methodVersion).toBe('criterion-evidence-v2');
    expect(result.packetHash).toBe(hashCriterionEvidencePacket({
      options: makeInput().options, criteria: makeInput().criteria, evidence: makeInput().evidence,
    }));
    expect(result.decision).toEqual({ type: 'RECOMMEND', optionId: 'pg18', reason: 'KEEP' });
    expect(result.cells[0]?.effectiveVerdict).toBe('SUPPORTED');
    expect(result.cells[0]?.anchors[0]).toMatchObject({ evidenceId: 'pg-doc', relation: 'SUPPORTS' });
    expect(result.cells[0]?.anchorAudits[0]?.checks.every(check => ['PASS', 'NOT_REQUIRED'].includes(check.status))).toBe(true);
  });

  it('rejects expired export rights at the supplied asOf time', () => {
    const input = makeInput({ evidence: makeInput().evidence.map(evidence => ({
      ...evidence,
      rightsRecord: { ...evidence.rightsRecord, rightsExpiry: '2026-12-02T23:59:59.999Z' },
    })) });

    const result = verifyCriterionAssessment(input);

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_exp', status: 'FAIL' }));
    expect(result.decision.type).toBe('DEFER');
  });

  it('does not bind evidence to a rival release just because the publisher is the same', () => {
    const input = makeInput({ evidence: makeInput().evidence.map(evidence => ({ ...evidence, release: '17' })) });

    const result = verifyCriterionAssessment(input);

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_opt', status: 'FAIL' }));
    expect(result.decision.type).toBe('DEFER');
  });

  it('requires the source to cover the option and criterion release intersection for either relation', () => {
    const input = makeInput({
      evidence: makeInput().evidence.map(evidence => ({ ...evidence, release: '17' })),
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'CONFLICT', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'CONTRADICTS',
        }],
      }] },
    });

    const result = verifyCriterionAssessment(input);

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_ver', status: 'FAIL' }));
  });

  it('accepts broad source releases for narrower criteria and rejects narrower sources for broad criteria', () => {
    const broadSource = makeInput({
      evidence: [makeReleaseEvidence('pg-doc', '>=18 <20')],
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '18.2' } }],
    });
    const narrowSource = makeInput({
      evidence: [makeReleaseEvidence('pg-doc', '18.2')],
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '18' } }],
    });

    expect(verifyCriterionAssessment(broadSource).cells[0]?.effectiveVerdict).toBe('SUPPORTED');
    expect(verifyCriterionAssessment(narrowSource).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_ver', status: 'FAIL' }));
  });

  it('fails closed for unsupported version syntax', () => {
    const result = verifyCriterionAssessment(makeInput({
      evidence: makeInput().evidence.map(evidence => ({ ...evidence, release: '^18.0' })),
    }));

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_ver', status: 'FAIL' }));
  });

  it('treats adjacent discrete patch bounds as empty and equivalent successor bounds as covered', () => {
    const options = makeInput().options.map(option => ({ id: option.id, productId: option.productId }));
    const emptyRange = makeInput({
      options,
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '>18.0.0 <18.0.1' } }],
      evidence: makeInput().evidence.map(evidence => ({ ...evidence, release: '18' })),
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'SUPPORTS',
        }],
      }] },
    });
    const equivalentRange = makeInput({
      options,
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '>18.0.0' } }],
      evidence: [makeReleaseEvidence('pg-doc', '>=18.0.1')],
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'SUPPORTS',
        }],
      }] },
    });

    expect(verifyCriterionAssessment(emptyRange).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
      guard: 'P_ver', status: 'FAIL', reasonCodes: ['VERSION_RANGE_EMPTY'],
    }));
    expect(verifyCriterionAssessment(equivalentRange).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
      guard: 'P_ver', status: 'PASS',
    }));
  });

  it('rejects empty ranges below the minimum and conjunctions with bare version tokens', () => {
    const options = makeInput().options.map(option => ({ id: option.id, productId: option.productId }));
    const emptyAtZero = makeInput({
      options,
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '<0' } }],
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'SUPPORTS',
        }],
      }] },
    });
    const bareConjunction = makeInput({
      options,
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '18 >=18' } }],
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'SUPPORTS',
        }],
      }] },
    });

    expect(verifyCriterionAssessment(emptyAtZero).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
      guard: 'P_ver', status: 'FAIL', reasonCodes: ['VERSION_RANGE_EMPTY'],
    }));
    expect(verifyCriterionAssessment(bareConjunction).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
      guard: 'P_ver', status: 'FAIL', reasonCodes: ['VERSION_EXPRESSION_UNSUPPORTED'],
    }));
  });

  it('rejects disjoint option and criterion releases regardless of the declared relation', () => {
    for (const relation of ['SUPPORTS', 'CONTRADICTS'] as const) {
      const result = verifyCriterionAssessment(makeInput({
        criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { release: '17' } }],
        evidence: [makeReleaseEvidence('pg-doc', '17')],
        assessment: { draftTopOptionId: 'pg18', cells: [{
          optionId: 'pg18', criterionId: 'json-table', rawVerdict: relation === 'SUPPORTS' ? 'SUPPORTED' : 'CONTRADICTED', anchors: [{
            evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation,
          }],
        }] },
      }));

      expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
        guard: 'P_ver', status: 'FAIL', reasonCodes: ['OPTION_CRITERION_RELEASE_MISMATCH'],
      }));
      expect(result.cells[0]?.effectiveVerdict).toBe('INSUFFICIENT');
    }
  });

  it('checks requested scope dimensions independently without fuzzy matching', () => {
    const result = verifyCriterionAssessment(makeInput({
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE', applicability: { platform: 'linux', topic: 'json-query' } }],
      evidence: makeInput().evidence.map(evidence => ({ ...evidence, platform: 'posix', topic: 'json' })),
    }));

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_scope', status: 'FAIL' }));
  });

  it('resolves repeated quotes only with exact UTF-16 offsets and rejects surrogate-splitting offsets', () => {
    const repeated = 'same 😀 quote; same 😀 quote';
    const repeatedInput = makeInput({
      evidence: makeInput().evidence.map(evidence => ({ ...evidence, excerpt: repeated })),
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'same 😀 quote', relation: 'SUPPORTS',
        }],
      }] },
    });
    const locatedInput = makeInput({
      ...repeatedInput,
      assessment: { ...repeatedInput.assessment, cells: [{
        ...repeatedInput.assessment.cells[0]!, anchors: [{
          evidenceId: 'pg-doc', quote: 'same 😀 quote', relation: 'SUPPORTS', locator: { start: 0, end: 13 },
        }],
      }] },
    });
    const splitSurrogateInput = makeInput({
      ...locatedInput,
      assessment: { ...locatedInput.assessment, cells: [{
        ...locatedInput.assessment.cells[0]!, anchors: [{
          evidenceId: 'pg-doc', quote: '😀', relation: 'SUPPORTS', locator: { start: 5, end: 6 },
        }],
      }] },
    });

    expect(verifyCriterionAssessment(repeatedInput).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_span', status: 'FAIL' }));
    expect(verifyCriterionAssessment(locatedInput).cells[0]?.anchorAudits[0]?.resolvedSpan).toEqual({ start: 0, end: 13 });
    expect(verifyCriterionAssessment(splitSurrogateInput).cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({ guard: 'P_span', status: 'FAIL' }));
  });

  it('does not treat relation labels as proof when polarity conflicts with the raw verdict', () => {
    const result = verifyCriterionAssessment(makeInput({
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg-doc', quote: 'PostgreSQL 18 supports JSON_TABLE', relation: 'CONTRADICTS',
        }],
      }] },
    }));

    expect(result.cells[0]?.effectiveVerdict).toBe('INSUFFICIENT');
    expect(result.cells[0]?.reasonCodes).toContain('POLARITY_MISMATCH');
  });

  it('never recommends from an empty mandatory criteria set', () => {
    const result = verifyCriterionAssessment(makeInput({ criteria: [], assessment: { draftTopOptionId: 'pg18', cells: [] } }));

    expect(result.decision).toEqual({ type: 'DEFER', reason: 'UNCLEAR', blockingCells: [] });
  });

  it('does not accept a one-option research request as a valid comparison matrix', () => {
    const input = makeInput({
      options: [makeInput().options[0]!],
      assessment: { draftTopOptionId: 'pg18', cells: [{
        optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [],
      }] },
    });

    expect(() => verifyCriterionAssessment(input)).toThrowError(expect.objectContaining({ reasonCode: 'INVALID_OPTION_COUNT' }));
  });

  it('rejects duplicate, unknown, and incomplete assessment bindings before verification', () => {
    const duplicateEvidence = makeInput();
    duplicateEvidence.evidence.push({ ...duplicateEvidence.evidence[0]! });
    const unknownCell = makeInput({ assessment: { draftTopOptionId: 'pg18', cells: [{
      optionId: 'missing-option', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [],
    }] } });
    const incomplete = makeInput();
    incomplete.assessment.cells.pop();

    expect(() => verifyCriterionAssessment(duplicateEvidence)).toThrowError(expect.objectContaining({ reasonCode: 'DUPLICATE_ID' }));
    expect(() => verifyCriterionAssessment(unknownCell)).toThrowError(expect.objectContaining({ reasonCode: 'UNKNOWN_CELL_BINDING' }));
    expect(() => verifyCriterionAssessment(incomplete)).toThrowError(CriterionAssessmentInputError);
  });

  it('fails the evidence identity check when the excerpt hash does not match the frozen excerpt', () => {
    const input = makeInput();
    input.evidence[0]!.excerptHash = 'b'.repeat(64);

    const result = verifyCriterionAssessment(input);

    expect(result.cells[0]?.anchorAudits[0]?.checks).toContainEqual(expect.objectContaining({
      guard: 'P_id', status: 'FAIL', reasonCodes: ['EXCERPT_HASH_MISMATCH'],
    }));
    expect(result.decision.type).toBe('DEFER');
  });

  it('rejects a mismatched frozen packet hash before evaluating anchors', () => {
    const input = makeInput({ packetHash: 'b'.repeat(64) });

    expect(() => verifyCriterionAssessment(input)).toThrowError(expect.objectContaining({ reasonCode: 'PACKET_HASH_MISMATCH' }));
  });

  it('reselects a different option when it is the first fully supported candidate', () => {
    const input = makeInput({
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE' }],
      evidence: [makeReleaseEvidence('pg18', '18'), makeReleaseEvidence('pg17', '17')],
      assessment: { draftTopOptionId: 'pg18', cells: [
        { optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'INSUFFICIENT', anchors: [] },
        { optionId: 'pg17', criterionId: 'json-table', rawVerdict: 'SUPPORTED', anchors: [{
          evidenceId: 'pg17', quote: 'supports JSON_TABLE', relation: 'SUPPORTS',
        }] },
      ] },
    });

    expect(verifyCriterionAssessment(input).decision).toEqual({ type: 'RECOMMEND', optionId: 'pg17', reason: 'RESELECT' });
  });

  it('defers on conflict when at least one option remains open', () => {
    const input = makeInput({
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE' }],
      evidence: [makeReleaseEvidence('pg18', '18'), makeReleaseEvidence('pg17', '17')],
      assessment: { draftTopOptionId: 'pg18', cells: [
        { optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'CONFLICT', anchors: [
          { evidenceId: 'pg18', quote: 'supports JSON_TABLE', relation: 'SUPPORTS' },
          { evidenceId: 'pg18', quote: 'supports JSON_TABLE', relation: 'CONTRADICTS' },
        ] },
        { optionId: 'pg17', criterionId: 'json-table', rawVerdict: 'INSUFFICIENT', anchors: [] },
      ] },
    });

    expect(verifyCriterionAssessment(input).decision).toEqual(expect.objectContaining({ type: 'DEFER', reason: 'CONFLICT' }));
  });

  it('does not let a conflict on an excluded candidate override no-feasible-option', () => {
    const input = makeInput({
      criteria: [{ id: 'json-table', text: 'Supports JSON_TABLE' }, { id: 'standby', text: 'Supports standby' }],
      evidence: [makeReleaseEvidence('pg18', '18'), makeReleaseEvidence('pg17', '17')],
      assessment: { draftTopOptionId: 'pg18', cells: [
        { optionId: 'pg18', criterionId: 'json-table', rawVerdict: 'CONFLICT', anchors: [
          { evidenceId: 'pg18', quote: 'supports JSON_TABLE', relation: 'SUPPORTS' },
          { evidenceId: 'pg18', quote: 'supports JSON_TABLE', relation: 'CONTRADICTS' },
        ] },
        { optionId: 'pg18', criterionId: 'standby', rawVerdict: 'CONTRADICTED', anchors: [{
          evidenceId: 'pg18', quote: 'supports JSON_TABLE', relation: 'CONTRADICTS',
        }] },
        { optionId: 'pg17', criterionId: 'json-table', rawVerdict: 'CONTRADICTED', anchors: [{
          evidenceId: 'pg17', quote: 'supports JSON_TABLE', relation: 'CONTRADICTS',
        }] },
        { optionId: 'pg17', criterionId: 'standby', rawVerdict: 'CONTRADICTED', anchors: [{
          evidenceId: 'pg17', quote: 'supports JSON_TABLE', relation: 'CONTRADICTS',
        }] },
      ] },
    });

    expect(verifyCriterionAssessment(input).decision).toEqual(expect.objectContaining({ type: 'DEFER', reason: 'NO_FEASIBLE_OPTION' }));
  });

  it('rejects malformed assessment enums and invalid evaluation times', () => {
    const invalidRelation = makeInput();
    (invalidRelation.assessment.cells[0]!.anchors[0] as { relation: string }).relation = 'MAYBE';
    const invalidAsOf = makeInput({ asOf: 'yesterday' });

    expect(() => verifyCriterionAssessment(invalidRelation)).toThrowError(expect.objectContaining({ reasonCode: 'INVALID_ANCHOR' }));
    expect(() => verifyCriterionAssessment(invalidAsOf)).toThrowError(expect.objectContaining({ reasonCode: 'INVALID_AS_OF' }));
  });
});
