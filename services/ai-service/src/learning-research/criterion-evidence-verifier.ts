import { createHash } from 'node:crypto';
import { AI_ANALYSIS_MAX_CRITERIA } from '@lms/types';
import {
  isResearchEvidenceProviderExportable,
  type ResearchEvidenceProviderExportFields,
} from './publisher-manifest.js';

export type CriterionVerifierVerdict = 'SUPPORTED' | 'CONTRADICTED' | 'INSUFFICIENT' | 'CONFLICT';
export type CriterionVerifierRelation = 'SUPPORTS' | 'CONTRADICTS';
export type CriterionVerifierMetadataBasis = 'PINNED_URL' | 'EXPLICIT_STATEMENT' | 'REVIEWED_SNAPSHOT';
export type CriterionVerifierGuard = 'P_id' | 'P_exp' | 'P_span' | 'P_opt' | 'P_ver' | 'P_scope';
export type CriterionVerifierStatus = 'PASS' | 'FAIL' | 'UNAVAILABLE' | 'NOT_REQUIRED';

export type CriterionEvidenceVerifierInput = {
  asOf: string;
  packetHash?: string;
  options: { id: string; productId: string; release?: string }[];
  criteria: {
    id: string;
    text: string;
    applicability?: { productId?: string; release?: string; platform?: string; topic?: string };
  }[];
  evidence: {
    id: string;
    url: string;
    excerpt: string;
    excerptHash: string;
    rightsRef: string;
    productId?: string;
    release?: string;
    platform?: string;
    topic?: string;
    metadataBasis: CriterionVerifierMetadataBasis;
    metadataSpan?: { start: number; end: number };
    rightsRecord: ResearchEvidenceProviderExportFields;
  }[];
  assessment: {
    draftTopOptionId?: string;
    cells: {
      optionId: string;
      criterionId: string;
      rawVerdict: CriterionVerifierVerdict;
      anchors: {
        evidenceId: string;
        quote: string;
        relation: CriterionVerifierRelation;
        locator?: { start: number; end: number };
      }[];
    }[];
  };
};

export type CriterionVerifierCheck = {
  guard: CriterionVerifierGuard;
  status: CriterionVerifierStatus;
  reasonCodes: string[];
  optionId: string;
  criterionId: string;
  evidenceId: string;
  resolvedSpan?: { start: number; end: number };
};

export type CriterionVerifierAnchorAudit = {
  evidenceId: string;
  relation: CriterionVerifierRelation;
  excerptHash?: string;
  resolvedSpan?: { start: number; end: number };
  valid: boolean;
  checks: CriterionVerifierCheck[];
};

export type CriterionVerifierCell = {
  optionId: string;
  criterionId: string;
  role: 'MANDATORY';
  rawVerdict: CriterionVerifierVerdict;
  anchors: { evidenceId: string; quote: string; relation: CriterionVerifierRelation; locator?: { start: number; end: number } }[];
  effectiveVerdict: CriterionVerifierVerdict;
  reasonCodes: string[];
  anchorAudits: CriterionVerifierAnchorAudit[];
};

export type CriterionVerifierDecision =
  | { type: 'RECOMMEND'; optionId: string; reason: 'KEEP' | 'RESELECT' }
  | {
    type: 'DEFER';
    reason: 'UNCLEAR' | 'NO_FEASIBLE_OPTION' | 'CONFLICT' | 'INSUFFICIENT';
    blockingCells: { optionId: string; criterionId: string }[];
  };

export type CriterionEvidenceVerifierOutput = {
  methodVersion: 'criterion-evidence-v2';
  packetHash: string;
  assessmentHash: string;
  checks: CriterionVerifierCheck[];
  cells: CriterionVerifierCell[];
  decision: CriterionVerifierDecision;
};

export class CriterionAssessmentInputError extends Error {
  constructor(readonly reasonCode: string) {
    super('Criterion assessment input is invalid');
    this.name = 'CriterionAssessmentInputError';
  }
}

type Version = [number, number, number];
type VersionSet = { lower: Version; upper?: Version };

const GUARDS: CriterionVerifierGuard[] = ['P_id', 'P_exp', 'P_span', 'P_opt', 'P_ver', 'P_scope'];
const SHA256 = /^[a-f0-9]{64}$/u;

function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).filter(key => object[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonicalize(object[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function hash(value: unknown): string {
  return createHash('sha256').update(canonicalize(value), 'utf8').digest('hex');
}

export function hashCriterionEvidencePacket(
  packet: Pick<CriterionEvidenceVerifierInput, 'options' | 'criteria' | 'evidence'>,
): string {
  return hash({ options: packet.options, criteria: packet.criteria, evidence: packet.evidence });
}

function hashText(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function isWellFormedUnicode(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index++;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

function isCodePointBoundary(value: string, offset: number): boolean {
  return offset <= 0 || offset >= value.length
    || !(value.charCodeAt(offset - 1) >= 0xd800 && value.charCodeAt(offset - 1) <= 0xdbff
      && value.charCodeAt(offset) >= 0xdc00 && value.charCodeAt(offset) <= 0xdfff);
}

function normalizedMetadataText(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en').replace(/[^a-z0-9]+/gu, ' ').trim();
}

export function isCriterionEvidenceMetadataSupported(evidence: CriterionEvidenceVerifierInput['evidence'][number]): boolean {
  const values = [evidence.productId, evidence.release, evidence.platform, evidence.topic].filter((value): value is string => Boolean(value));
  if (!values.length) return false;
  if (evidence.metadataBasis === 'PINNED_URL') {
    const pinnedUrl = ` ${normalizedMetadataText(evidence.url)} `;
    return values.every(value => pinnedUrl.includes(` ${normalizedMetadataText(value)} `));
  }
  if (evidence.metadataBasis !== 'EXPLICIT_STATEMENT' && evidence.metadataBasis !== 'REVIEWED_SNAPSHOT') return false;
  const span = evidence.metadataSpan;
  if (!span || !Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < 0
    || span.end <= span.start || span.end > evidence.excerpt.length
    || !isCodePointBoundary(evidence.excerpt, span.start) || !isCodePointBoundary(evidence.excerpt, span.end)) return false;
  const statement = ` ${normalizedMetadataText(evidence.excerpt.slice(span.start, span.end))} `;
  return values.every(value => statement.includes(` ${normalizedMetadataText(value)} `));
}

function validateInput(input: CriterionEvidenceVerifierInput, maxCriteria: number): void {
  if (!input || typeof input !== 'object' || !Array.isArray(input.options) || !Array.isArray(input.criteria)
    || !Array.isArray(input.evidence) || !input.assessment || !Array.isArray(input.assessment.cells)) {
    throw new CriterionAssessmentInputError('MALFORMED_ASSESSMENT');
  }
  if (typeof input.asOf !== 'string' || !Number.isFinite(Date.parse(input.asOf))
    || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/u.test(input.asOf)) {
    throw new CriterionAssessmentInputError('INVALID_AS_OF');
  }
  if (input.packetHash !== undefined && !SHA256.test(input.packetHash)) throw new CriterionAssessmentInputError('INVALID_PACKET_HASH');
  if (input.options.length === 1) throw new CriterionAssessmentInputError('INVALID_OPTION_COUNT');
  if (input.options.length > 3 || input.criteria.length > maxCriteria) throw new CriterionAssessmentInputError('MATRIX_TOO_LARGE');
  const bounded = (value: unknown, max: number, required = false): value is string => typeof value === 'string'
    && value.length <= max && (!required || value.trim().length > 0);
  const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const identifier = (value: unknown): value is string => bounded(value, 160, true) && /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u.test(value);
  for (const option of input.options) {
    if (!option || !identifier(option.id) || !identifier(option.productId)
      || (option.release !== undefined && !bounded(option.release, 120, true))) throw new CriterionAssessmentInputError('INVALID_OPTION');
  }
  for (const criterion of input.criteria) {
    if (!criterion || !identifier(criterion.id) || !bounded(criterion.text, 2_000, true)) throw new CriterionAssessmentInputError('INVALID_CRITERION');
    if (criterion.applicability !== undefined && (!record(criterion.applicability)
      || Object.keys(criterion.applicability).some(key => !['productId', 'release', 'platform', 'topic'].includes(key)))) {
      throw new CriterionAssessmentInputError('INVALID_APPLICABILITY');
    }
    for (const value of Object.values(criterion.applicability ?? {})) {
      if (value !== undefined && !bounded(value, 160, true)) throw new CriterionAssessmentInputError('INVALID_APPLICABILITY');
    }
  }
  for (const evidence of input.evidence) {
    if (!evidence || !identifier(evidence.id) || !bounded(evidence.url, 2_048, true)
      || !bounded(evidence.excerpt, 1_600, true) || !isWellFormedUnicode(evidence.excerpt)
      || !bounded(evidence.excerptHash, 64, true) || !bounded(evidence.rightsRef, 160, true)
      || !['PINNED_URL', 'EXPLICIT_STATEMENT', 'REVIEWED_SNAPSHOT'].includes(evidence.metadataBasis)
      || !evidence.rightsRecord || !['EXTERNAL', 'NEXEDU_PUBLIC'].includes(evidence.rightsRecord.sourceKind)
      || !bounded(evidence.rightsRecord.publisherKey, 160, true) || !bounded(evidence.rightsRecord.normalizedUrl, 2_048, true)
      || !bounded(evidence.rightsRecord.rightsRef, 160, true)) throw new CriterionAssessmentInputError('INVALID_EVIDENCE');
    if (evidence.rightsRecord.rightsExpiry !== undefined && (typeof evidence.rightsRecord.rightsExpiry !== 'string'
      || !Number.isFinite(Date.parse(evidence.rightsRecord.rightsExpiry)))) throw new CriterionAssessmentInputError('INVALID_RIGHTS_EXPIRY');
    for (const value of [evidence.productId, evidence.release, evidence.platform, evidence.topic]) {
      if (value !== undefined && !bounded(value, 160, true)) throw new CriterionAssessmentInputError('INVALID_EVIDENCE_METADATA');
    }
  }
  const unique = (values: readonly { id: string }[]) => new Set(values.map(value => value.id)).size === values.length;
  if (!unique(input.options) || !unique(input.criteria) || !unique(input.evidence)) throw new CriterionAssessmentInputError('DUPLICATE_ID');

  const optionIds = new Set(input.options.map(option => option.id));
  const criterionIds = new Set(input.criteria.map(criterion => criterion.id));
  const cells = new Set<string>();
  for (const cell of input.assessment.cells) {
    if (!cell || !bounded(cell.optionId, 160, true) || !bounded(cell.criterionId, 160, true)
      || !['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT'].includes(cell.rawVerdict)) {
      throw new CriterionAssessmentInputError('INVALID_CELL');
    }
    if (!optionIds.has(cell.optionId) || !criterionIds.has(cell.criterionId)) throw new CriterionAssessmentInputError('UNKNOWN_CELL_BINDING');
    const key = `${cell.optionId}\u0000${cell.criterionId}`;
    if (cells.has(key)) throw new CriterionAssessmentInputError('DUPLICATE_CELL');
    cells.add(key);
    if (!Array.isArray(cell.anchors) || cell.anchors.length > 2) throw new CriterionAssessmentInputError('TOO_MANY_ANCHORS');
    for (const anchor of cell.anchors) {
      if (!anchor || !identifier(anchor.evidenceId) || !bounded(anchor.quote, 1_000, true)
        || [...anchor.quote].length > 120 || !['SUPPORTS', 'CONTRADICTS'].includes(anchor.relation)) {
        throw new CriterionAssessmentInputError('INVALID_ANCHOR');
      }
      if (anchor.locator !== undefined && (!record(anchor.locator) || !Number.isInteger(anchor.locator.start) || !Number.isInteger(anchor.locator.end))) {
        throw new CriterionAssessmentInputError('INVALID_LOCATOR');
      }
    }
  }
  if (input.criteria.length && input.options.length
    && cells.size !== input.options.length * input.criteria.length) throw new CriterionAssessmentInputError('INCOMPLETE_MATRIX');
}

function parseVersionSet(expression: string): VersionSet | undefined {
  const text = expression.trim();
  if (!text || /[+~^,*|]/u.test(text)) return undefined;
  const tokens = text.split(/\s+/u);
  const comparatorExpression = tokens.every(token => /^(?:>=|>|<=|<|=)?\d+(?:\.\d+){0,2}$/u.test(token));
  if (!comparatorExpression) return undefined;

  if (tokens.length === 1 && /^\d+(?:\.\d+){0,2}$/u.test(tokens[0]!)) {
    const parts = tokens[0]!.split('.').map(Number);
    if (parts.some(part => !Number.isSafeInteger(part) || part < 0)) return undefined;
    if (parts.length === 1) return { lower: [parts[0]!, 0, 0], upper: [parts[0]! + 1, 0, 0] };
    if (parts.length === 2) return { lower: [parts[0]!, parts[1]!, 0], upper: [parts[0]!, parts[1]! + 1, 0] };
    const version = parts as Version;
    const upper = successorVersion(version);
    return upper ? { lower: version, upper } : undefined;
  }

  if (tokens.length > 1 && tokens.some(token => /^\d/u.test(token))) return undefined;
  let lower: Version = [0, 0, 0];
  let upper: Version | undefined;
  for (const token of tokens) {
    const match = /^(>=|>|<=|<|=)?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/u.exec(token);
    if (!match) return undefined;
    const numbers = [match[2], match[3] ?? '0', match[4] ?? '0'].map(Number);
    if (numbers.some(part => !Number.isSafeInteger(part) || part < 0)) return undefined;
    const version = numbers as Version;
    const operator = match[1]!;
    if (operator === '>=' || operator === '>') {
      const bound = operator === '>' ? successorVersion(version) : version;
      if (!bound) return undefined;
      if (compareVersion(bound, lower) > 0) lower = bound;
    } else if (operator === '<' || operator === '<=') {
      const bound = operator === '<=' ? successorVersion(version) : version;
      if (!bound) return undefined;
      if (!upper || compareVersion(bound, upper) < 0) upper = bound;
    } else {
      const bound = successorVersion(version);
      if (!bound) return undefined;
      if (compareVersion(version, lower) > 0) lower = version;
      if (!upper || compareVersion(bound, upper) < 0) upper = bound;
    }
  }
  return { lower, ...(upper ? { upper } : {}) };
}

function successorVersion(version: Version): Version | undefined {
  if (version[2] === Number.MAX_SAFE_INTEGER) return undefined;
  return [version[0], version[1], version[2] + 1];
}

function compareVersion(a: Version, b: Version): number {
  for (let index = 0; index < 3; index++) if (a[index] !== b[index]) return a[index]! < b[index]! ? -1 : 1;
  return 0;
}

function isNonEmpty(set: VersionSet): boolean {
  return !set.upper || compareVersion(set.lower, set.upper) < 0;
}

function intersect(a: VersionSet, b: VersionSet): VersionSet | undefined {
  const lower = compareVersion(a.lower, b.lower) >= 0 ? a.lower : b.lower;
  const upper = a.upper && b.upper ? (compareVersion(a.upper, b.upper) <= 0 ? a.upper : b.upper) : a.upper ?? b.upper;
  return { lower, ...(upper ? { upper } : {}) };
}

function subsetOf(a: VersionSet, b: VersionSet): boolean {
  return compareVersion(a.lower, b.lower) >= 0
    && (!b.upper || Boolean(a.upper && compareVersion(a.upper, b.upper) <= 0));
}

function unavailable(guard: CriterionVerifierGuard, optionId: string, criterionId: string, evidenceId: string, reason: string): CriterionVerifierCheck {
  return { guard, status: 'UNAVAILABLE', reasonCodes: [reason], optionId, criterionId, evidenceId };
}

function check(status: CriterionVerifierStatus, reasonCodes: string[] = [], resolvedSpan?: { start: number; end: number }): Omit<CriterionVerifierCheck, 'guard' | 'optionId' | 'criterionId' | 'evidenceId'> {
  return { status, reasonCodes, ...(resolvedSpan ? { resolvedSpan } : {}) };
}

function findSpan(excerpt: string, quote: string, locator?: { start: number; end: number }): { start: number; end: number } | undefined {
  if (!quote || !isWellFormedUnicode(quote) || !isWellFormedUnicode(excerpt) || excerpt.length > 1_600) return undefined;
  if (locator) {
    if (!Number.isInteger(locator.start) || !Number.isInteger(locator.end) || locator.start < 0 || locator.end <= locator.start
      || locator.end > excerpt.length || !isCodePointBoundary(excerpt, locator.start) || !isCodePointBoundary(excerpt, locator.end)) return undefined;
    return excerpt.slice(locator.start, locator.end) === quote ? locator : undefined;
  }
  const first = excerpt.indexOf(quote);
  if (first < 0 || excerpt.indexOf(quote, first + 1) >= 0) return undefined;
  const end = first + quote.length;
  return isCodePointBoundary(excerpt, first) && isCodePointBoundary(excerpt, end) ? { start: first, end } : undefined;
}

export function reduceCriterionCell(
  rawVerdict: CriterionVerifierVerdict,
  anchors: readonly { relation: CriterionVerifierRelation; structurallyValid: boolean; dedupeKey?: string }[],
): { effectiveVerdict: CriterionVerifierVerdict; reasonCodes: string[] } {
  const seen = new Set<string>();
  const valid = anchors.filter(anchor => {
    if (!anchor.structurallyValid) return false;
    if (!anchor.dedupeKey) return true;
    if (seen.has(anchor.dedupeKey)) return false;
    seen.add(anchor.dedupeKey);
    return true;
  });
  const support = valid.some(anchor => anchor.relation === 'SUPPORTS');
  const contradiction = valid.some(anchor => anchor.relation === 'CONTRADICTS');
  if (support && contradiction) return { effectiveVerdict: 'CONFLICT', reasonCodes: [] };
  if (support) return rawVerdict === 'SUPPORTED' || rawVerdict === 'CONFLICT'
    ? { effectiveVerdict: 'SUPPORTED', reasonCodes: [] }
    : { effectiveVerdict: 'INSUFFICIENT', reasonCodes: ['POLARITY_MISMATCH'] };
  if (contradiction) return rawVerdict === 'CONTRADICTED' || rawVerdict === 'CONFLICT'
    ? { effectiveVerdict: 'CONTRADICTED', reasonCodes: [] }
    : { effectiveVerdict: 'INSUFFICIENT', reasonCodes: ['POLARITY_MISMATCH'] };
  return { effectiveVerdict: 'INSUFFICIENT', reasonCodes: [] };
}

export function decideCriterionAssessment(
  options: readonly CriterionEvidenceVerifierInput['options'][number][],
  criteria: readonly CriterionEvidenceVerifierInput['criteria'][number][],
  cells: readonly Pick<CriterionVerifierCell, 'optionId' | 'criterionId' | 'effectiveVerdict'>[],
  draftTopOptionId?: string,
): CriterionVerifierDecision {
  if (!options.length || !criteria.length) return { type: 'DEFER', reason: 'UNCLEAR', blockingCells: [] };
  const byCell = new Map(cells.map(cell => [`${cell.optionId}\u0000${cell.criterionId}`, cell.effectiveVerdict]));
  const orderedOptions = [...options].sort((a, b) => Number(b.id === draftTopOptionId) - Number(a.id === draftTopOptionId));
  const selected = orderedOptions.find(option => criteria.every(criterion => byCell.get(`${option.id}\u0000${criterion.id}`) === 'SUPPORTED'));
  if (selected) return { type: 'RECOMMEND', optionId: selected.id, reason: selected.id === draftTopOptionId ? 'KEEP' : 'RESELECT' };

  const openOptions = options.filter(option => criteria.every(criterion => byCell.get(`${option.id}\u0000${criterion.id}`) !== 'CONTRADICTED'));
  const reason = !openOptions.length ? 'NO_FEASIBLE_OPTION'
    : openOptions.some(option => criteria.some(criterion => byCell.get(`${option.id}\u0000${criterion.id}`) === 'CONFLICT')) ? 'CONFLICT' : 'INSUFFICIENT';
  return {
    type: 'DEFER', reason,
    blockingCells: cells.filter(cell => cell.effectiveVerdict !== 'SUPPORTED').map(({ optionId, criterionId }) => ({ optionId, criterionId })),
  };
}

export function verifyCriterionAssessment(
  input: CriterionEvidenceVerifierInput, scope: 'RESEARCH' | 'KNOWLEDGE_ANALYST' = 'RESEARCH',
): CriterionEvidenceVerifierOutput {
  validateInput(input, scope === 'KNOWLEDGE_ANALYST' ? AI_ANALYSIS_MAX_CRITERIA : 3);
  const packet = { options: input.options, criteria: input.criteria, evidence: input.evidence };
  const packetHash = hashCriterionEvidencePacket(packet);
  if (input.packetHash && input.packetHash !== packetHash) throw new CriterionAssessmentInputError('PACKET_HASH_MISMATCH');
  const assessmentHash = hash(input.assessment);
  const evidenceById = new Map<string, typeof input.evidence>();
  for (const evidence of input.evidence) evidenceById.set(evidence.id, [...(evidenceById.get(evidence.id) ?? []), evidence]);
  const optionById = new Map(input.options.map(option => [option.id, option]));
  const criterionById = new Map(input.criteria.map(criterion => [criterion.id, criterion]));
  const flatChecks: CriterionVerifierCheck[] = [];
  const cells: CriterionVerifierCell[] = [];
  const asOfMs = Date.parse(input.asOf);

  for (const rawCell of input.assessment.cells) {
    const option = optionById.get(rawCell.optionId)!;
    const criterion = criterionById.get(rawCell.criterionId)!;
    const anchorAudits: CriterionVerifierAnchorAudit[] = rawCell.anchors.map(anchor => {
      const matches = evidenceById.get(anchor.evidenceId) ?? [];
      const evidence = matches.length === 1 ? matches[0] : undefined;
      const checks: CriterionVerifierCheck[] = [];
      let span: { start: number; end: number } | undefined;
      const idValid = Boolean(evidence && SHA256.test(evidence.excerptHash) && hashText(evidence.excerpt) === evidence.excerptHash);
      checks.push({ guard: 'P_id', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(idValid ? 'PASS' : 'FAIL', [matches.length !== 1 ? (matches.length ? 'DUPLICATE_EVIDENCE_ID' : 'EVIDENCE_NOT_FOUND')
          : idValid ? '' : 'EXCERPT_HASH_MISMATCH'].filter(Boolean)) });
      if (!evidence || !idValid) {
        for (const guard of GUARDS.slice(1)) checks.push(unavailable(guard, rawCell.optionId, rawCell.criterionId, anchor.evidenceId, 'EVIDENCE_ID_UNAVAILABLE'));
        flatChecks.push(...checks);
        return { evidenceId: anchor.evidenceId, relation: anchor.relation, valid: false, checks };
      }

      const rightsRecord = evidence.rightsRecord;
      const rightsValid = Number.isFinite(asOfMs) && evidence.rightsRef === rightsRecord.rightsRef && evidence.url === rightsRecord.normalizedUrl
        && isResearchEvidenceProviderExportable(rightsRecord, asOfMs);
      checks.push({ guard: 'P_exp', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(rightsValid ? 'PASS' : 'FAIL', [rightsValid ? '' : !Number.isFinite(asOfMs) ? 'INVALID_AS_OF' : 'RIGHTS_OR_EXPORT_DENIED'].filter(Boolean)) });

      span = findSpan(evidence.excerpt, anchor.quote, anchor.locator);
      checks.push({ guard: 'P_span', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(span ? 'PASS' : 'FAIL', [span ? '' : 'QUOTE_SPAN_INVALID'].filter(Boolean), span) });

      const sourceRelease = evidence.release ? parseVersionSet(evidence.release) : undefined;
      const optionRelease = option.release ? parseVersionSet(option.release) : undefined;
      const productMatches = evidence.productId === option.productId
        && (!criterion.applicability?.productId || criterion.applicability.productId === option.productId);
      const optionVersionMatches = !option.release || Boolean(sourceRelease && optionRelease && subsetOf(optionRelease, sourceRelease));
      const metadataSpan = evidence.metadataSpan;
      const metadataBasisValid = isCriterionEvidenceMetadataSupported(evidence);
      const productChecksOut = productMatches && optionVersionMatches && metadataBasisValid;
      checks.push({ guard: 'P_opt', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(productChecksOut ? 'PASS' : 'FAIL', [!productMatches ? 'PRODUCT_ID_MISMATCH' : '',
          !optionVersionMatches ? 'OPTION_RELEASE_NOT_COVERED' : '', !metadataBasisValid ? 'IDENTITY_METADATA_UNTRUSTED' : ''].filter(Boolean)) });

      const criterionRelease = criterion.applicability?.release ? parseVersionSet(criterion.applicability.release) : undefined;
      const versionRequired = Boolean(option.release || criterion.applicability?.release);
      let versionStatus: CriterionVerifierStatus = 'NOT_REQUIRED';
      const versionReasons: string[] = [];
      if (versionRequired) {
        if ((option.release && !optionRelease) || (criterion.applicability?.release && !criterionRelease) || !sourceRelease) {
          versionStatus = 'FAIL';
          versionReasons.push('VERSION_EXPRESSION_UNSUPPORTED');
        } else if (!isNonEmpty(sourceRelease) || (optionRelease && !isNonEmpty(optionRelease))
          || (criterionRelease && !isNonEmpty(criterionRelease))) {
          versionStatus = 'FAIL';
          versionReasons.push('VERSION_RANGE_EMPTY');
        } else {
          const target = optionRelease && criterionRelease ? intersect(optionRelease, criterionRelease) : optionRelease ?? criterionRelease;
          if (!target || (optionRelease && criterionRelease && !isNonEmpty(target))) {
            versionStatus = 'FAIL';
            versionReasons.push('OPTION_CRITERION_RELEASE_MISMATCH');
          } else if (!subsetOf(target, sourceRelease!)) {
            versionStatus = 'FAIL';
            versionReasons.push('SOURCE_RELEASE_DOES_NOT_COVER_TARGET');
          } else versionStatus = 'PASS';
        }
      }
      checks.push({ guard: 'P_ver', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(versionStatus, versionReasons) });

      const scopeRequirements = [
        ['platform', criterion.applicability?.platform, evidence.platform],
        ['topic', criterion.applicability?.topic, evidence.topic],
      ] as const;
      const missingScope = scopeRequirements.filter(([, required, provided]) => required && required !== provided && provided !== 'all').map(([key]) => key);
      checks.push({ guard: 'P_scope', optionId: rawCell.optionId, criterionId: rawCell.criterionId, evidenceId: anchor.evidenceId,
        ...check(missingScope.length ? 'FAIL' : scopeRequirements.some(([, required]) => required) ? 'PASS' : 'NOT_REQUIRED',
          missingScope.map(dimension => `SCOPE_${dimension.toUpperCase()}_NOT_COVERED`)) });
      flatChecks.push(...checks);
      const valid = checks.every(item => item.status === 'PASS' || item.status === 'NOT_REQUIRED');
      return { evidenceId: anchor.evidenceId, relation: anchor.relation, excerptHash: evidence.excerptHash,
        ...(span ? { resolvedSpan: span } : {}), valid, checks };
    });

    const reduced = reduceCriterionCell(rawCell.rawVerdict, anchorAudits.map(anchor => ({
      relation: anchor.relation,
      structurallyValid: anchor.valid,
      dedupeKey: anchor.resolvedSpan && anchor.excerptHash
        ? `${anchor.excerptHash}\u0000${anchor.resolvedSpan.start}\u0000${anchor.resolvedSpan.end}\u0000${anchor.relation}` : undefined,
    })));
    cells.push({ ...rawCell, role: 'MANDATORY', effectiveVerdict: reduced.effectiveVerdict,
      reasonCodes: reduced.reasonCodes, anchorAudits });
  }

  const decision = decideCriterionAssessment(input.options, input.criteria, cells, input.assessment.draftTopOptionId);
  return { methodVersion: 'criterion-evidence-v2', packetHash, assessmentHash, checks: flatChecks, cells, decision };
}
