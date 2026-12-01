import {
  RESEARCH_BOUNDS,
  RESEARCH_GRAPH_V2_BOUNDS,
  researchResultV1Schema,
  type ResearchEvidenceV1,
  type ResearchModeV1, type ResearchOutputProfile,
  type ResearchResultV1,
  type ResearchStepArtifactV2,
} from '@lms/types';

export type ResearchValidationScope = {
  allowedQuestionIds: readonly string[];
  allowEmptyEvidence?: boolean;
  versionConstraint?: string;
  researchMode?: ResearchModeV1;
  strictV2?: boolean;
  outputProfile?: ResearchOutputProfile;
  requiredQuestionIds?: readonly string[];
};

const SEMANTIC_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where', 'which', 'using', 'use', 'used',
  'can', 'could', 'should', 'would', 'will', 'are', 'was', 'were', 'been', 'have', 'has', 'had', 'not', 'but',
  'more', 'most', 'only', 'also', 'such', 'over', 'under', 'about', 'than', 'then', 'they', 'their', 'them',
  'server', 'service', 'system', 'support', 'supports', 'supported', 'data', 'client', 'layer', 'mode', 'app',
  'cua', 'cho', 'voi', 'cac', 'mot', 'nhung', 'trong', 'ngoai', 'duoc', 'khong', 'khi', 'neu', 'theo', 'nay',
  'nhu', 've', 'va', 'la', 'de', 'co', 'tu', 'den', 'tai', 'tren', 'duoi', 'ban', 'can', 'nen', 'dung', 'su',
]);

const VI_EN_TECH_SYNONYMS: ReadonlyArray<[RegExp, string[]]> = [
  [/xac\s*thuc|dang\s*nhap/gu, ['auth', 'authentication', 'jwt', 'oauth', 'session']],
  [/phan\s*quyen|uy\s*quyen/gu, ['rbac', 'authorization', 'access', 'permission']],
  [/bao\s*mat|an\s*toan/gu, ['security', 'owasp', 'csrf', 'xss', 'ssrf']],
  [/co\s*so\s*du\s*lieu|csdl/gu, ['database', 'sql', 'postgresql', 'sqlite']],
  [/ban\s*sao|nhan\s*ban/gu, ['replication', 'replica', 'standby']],
  [/du\s*phong|chuyen\s*doi/gu, ['standby', 'failover']],
  [/tro\s*nang|tiep\s*can|khuyet\s*tat/gu, ['accessibility', 'wcag', 'aria']],
  [/giao\s*thuc/gu, ['protocol', 'http', 'rfc']],
  [/chi\s*tiet\s*loi|bao\s*loi/gu, ['error', 'problem', 'rfc9457', '9457']],
  [/phien\s*ban/gu, ['version', 'release']],
  [/hieu\s*nang/gu, ['performance', 'latency', 'throughput']],
  [/sap\s*xep|thu\s*tu/gu, ['order', 'sort', 'limit', 'combining']],
  [/gop|ket\s*hop|trung\s*lap/gu, ['union', 'join', 'distinct', 'duplicate', 'all']],
  [/chi\s*muc/gu, ['index', 'indexing', 'gin', 'btree']],
  [/sao\s*luu|khoi\s*phuc/gu, ['backup', 'recovery', 'restore']],
];

function foldText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/Đ/gu, 'D')
    .toLowerCase();
}

export function extractResearchSemanticTokens(text: string): Set<string> {
  const folded = foldText(text);
  const tokens = new Set<string>();
  for (const match of folded.matchAll(/[a-z0-9][a-z0-9._-]{1,}/gu)) {
    const raw = match[0];
    if (raw.length >= 3 && !SEMANTIC_STOPWORDS.has(raw)) {
      tokens.add(raw);
    } else if (/^(?:pg|db|go|ui|io|s3|\d{2,4})$/u.test(raw)) {
      tokens.add(raw);
    }
    for (const part of raw.split(/[._-]/u)) {
      if ((part.length >= 3 || /^(?:pg|db|go|ui|io|s3|\d{2,4})$/u.test(part)) && !SEMANTIC_STOPWORDS.has(part)) {
        tokens.add(part);
      }
    }
  }
  for (const [pattern, aliases] of VI_EN_TECH_SYNONYMS) {
    pattern.lastIndex = 0;
    if (pattern.test(folded)) {
      for (const alias of aliases) tokens.add(alias);
    }
  }
  return tokens;
}

const ENTITY_TOKENS = new Set(['postgresql', 'postgres', 'react', 'nodejs', 'python', 'sqlite', 'mysql', 'docker', 'kubernetes', 'fastapi', 'nestjs', 'nextjs', 'rfc', 'version', 'release', 'reference', 'section', 'official', 'documentation', 'provides', 'supports', 'verifies']);

export function hasResearchPredicateSupport(claim: string, evidence: readonly ResearchEvidenceV1[]): boolean {
  const predicates = [...extractResearchSemanticTokens(claim)].filter((token) => !ENTITY_TOKENS.has(token) && !/^v?\d+(?:\.\d+)*$/u.test(token));
  const sourceTokens = extractResearchSemanticTokens(evidence.map((item) => item.excerpt ?? '').join(' '));
  return predicates.some((token) => sourceTokens.has(token));
}

function stripNonVersionNumbers(input: string): string {
  return input
    // Remove ISO dates/timestamps so 2026-11-22 doesn't leak 11/22 as version numbers.
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}(?:t[0-9:.z+-]+)?\b/giu, ' ')
    // Remove section/clause/chapter/port markers like section:9.16 or port 8080.
    .replace(/\b(?:section|sec\.?|chapter|clause|port|heading)\s*[:#-]?\s*\d+(?:\.\d+)*\b/giu, ' ');
}

function parseVersionConstraintNumbers(constraint?: string): { targetTokens: Set<string>; versions: string[]; pureNumeric: boolean } | null {
  if (!constraint?.trim()) return null;
  const cleaned = stripNonVersionNumbers(foldText(constraint));
  const versions = [...cleaned.matchAll(/\bv?(\d+(?:\.\d+)?)\b/gu)].map((m) => m[1]!);
  if (versions.length === 0) return null;
  const targetTokens = new Set<string>();
  for (const token of extractResearchSemanticTokens(cleaned)) {
    if (!/^\d+(?:\.\d+)?$/u.test(token) && token !== 'vs') {
      targetTokens.add(token);
      if (token === 'pg' || token === 'postgres' || token === 'postgresql') {
        targetTokens.add('pg');
        targetTokens.add('postgres');
        targetTokens.add('postgresql');
      }
    }
  }
  return { targetTokens, versions, pureNumeric: targetTokens.size === 0 };
}

function extractObservedVersions(text: string): string[] {
  const cleaned = stripNonVersionNumbers(foldText(text));
  if (!cleaned.trim()) return [];
  const results: string[] = [];
  for (const match of cleaned.matchAll(/\b(v)?(\d+(?:\.\d+)?)\b/giu)) {
    const hasVPrefix = Boolean(match[1]);
    const ver = match[2]!;
    const major = Number(ver.split('.')[0]);
    if (!Number.isFinite(major)) continue;
    // Accept major.minor (e.g. 2.2, 3.11), v-prefixed (v22), or standalone/major >= 5 and < 100 (excludes 2026 years / 9457 RFCs).
    if (ver.includes('.') || hasVPrefix || (major >= 5 && major < 100)) {
      results.push(ver);
    }
  }
  return results;
}

function versionMatchesRequirement(req: string, obs: string): boolean {
  if (req === obs) return true;
  if (req.includes('.') && obs.includes('.')) {
    return req === obs;
  }
  if (!req.includes('.') && !obs.includes('.')) {
    return req === obs;
  }
  return req.split('.')[0] === obs.split('.')[0];
}

function hasVersionMismatch(
  constraint: { targetTokens: Set<string>; versions: string[]; pureNumeric: boolean },
  scopeOrVersion: string,
  citedEvidence: ResearchEvidenceV1[],
): string | null {
  const candidates: Array<{ text: string; isVersionField: boolean }> = [
    { text: scopeOrVersion, isVersionField: true },
    ...citedEvidence.flatMap((ev) => [
      { text: ev.publishedAtOrVersion ?? '', isVersionField: true },
      ...(!constraint.pureNumeric ? [{ text: ev.title, isVersionField: false }] : []),
    ]),
  ];
  for (const { text, isVersionField } of candidates) {
    const trimmed = text.trim();
    if (!trimmed) continue;
    const textTokens = extractResearchSemanticTokens(trimmed);
    const sameSubject =
      (isVersionField && constraint.pureNumeric) ||
      [...constraint.targetTokens].some((t) => textTokens.has(t)) ||
      (isVersionField && /^\s*v?\d+(?:\.\d+)?\s*$/iu.test(trimmed));
    if (!sameSubject) continue;
    const observedVersions = extractObservedVersions(trimmed);
    for (const obs of observedVersions) {
      const matches = constraint.versions.some((req) => versionMatchesRequirement(req, obs));
      if (!matches) {
        return `Expected version matching [${constraint.versions.join(', ')}], found "${obs}" in "${trimmed}"`;
      }
    }
  }
  return null;
}

export function hasResearchEvidenceVersionMismatch(versionConstraint: string, citedEvidence: ResearchEvidenceV1[]): boolean {
  const parsed = parseVersionConstraintNumbers(versionConstraint);
  return Boolean(parsed && hasVersionMismatch(parsed, '', citedEvidence));
}

export type ResearchValidationOutcome = {
  valid: boolean;
  errors: string[];
  normalizedResult?: ResearchResultV1;
};

/**
 * Deterministically validates a synthesized ResearchResultV1 against server-issued evidence
 * and allowed question IDs. Blocks fabricated citations, unverified URLs, and invalid statuses.
 */
export function validateResearchResult(
  rawResult: unknown,
  evidence: readonly ResearchEvidenceV1[],
  scope: ResearchValidationScope,
): ResearchValidationOutcome {
  const parsed = researchResultV1Schema.safeParse(rawResult);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`),
    };
  }

  const result = parsed.data;
  const errors: string[] = [];
  const prose = [result.summary, ...result.findings.map((finding) => finding.claim), ...result.limitations];
  if (result.nextCheck) prose.push(result.nextCheck);
  if (prose.some((text) => !/[\p{L}\p{N}]/u.test(text))) {
    errors.push('Research report contains placeholder prose; write a concrete summary, finding, limitation or next check.');
  }
  const evidenceById = new Map(evidence.map((ev) => [ev.evidenceId, ev]));
  const allowedQuestions = new Set(scope.allowedQuestionIds);
  const referencedEvidenceIds = new Set<string>();

  const uniqueSources: typeof result.sources = [];
  const seenSourceIds = new Set<string>();
  for (const source of result.sources) {
    const known = evidenceById.get(source.evidenceId);
    if (!known) {
      errors.push(`Fabricated source evidenceId: ${source.evidenceId}`);
      continue;
    }
    if (source.url && !known.normalizedUrl) {
      errors.push(`Source URL unexpected for ${source.evidenceId}`);
      continue;
    }
    if (source.url && known.normalizedUrl && source.url !== known.normalizedUrl) {
      errors.push(`Source URL mismatch for ${source.evidenceId}`);
      continue;
    }
    if (source.entityId && !known.entityId) {
      errors.push(`Source entityId unexpected for ${source.evidenceId}`);
      continue;
    }
    if (source.entityId && known.entityId && source.entityId !== known.entityId) {
      errors.push(`Source entityId mismatch for ${source.evidenceId}`);
      continue;
    }
    if (!seenSourceIds.has(source.evidenceId)) {
      seenSourceIds.add(source.evidenceId);
      uniqueSources.push(source);
    }
  }

  const parsedVersionConstraint = parseVersionConstraintNumbers(scope.versionConstraint);
  let demotedUncitedCount = 0;
  const normalizedFindings = result.findings.map((finding) => {
    if (!allowedQuestions.has(finding.questionId)) {
      errors.push(`Unknown questionId in finding ${finding.findingId}: ${finding.questionId}`);
    }
    const citedEvidence: ResearchEvidenceV1[] = [];
    for (const refId of finding.evidenceIds) {
      const ev = evidenceById.get(refId);
      if (!ev) {
        errors.push(`Fabricated finding evidenceId in ${finding.findingId}: ${refId}`);
      } else {
        citedEvidence.push(ev);
        referencedEvidenceIds.add(refId);
      }
    }
    if (finding.status === 'SUPPORTED' && finding.evidenceIds.length === 0) {
      demotedUncitedCount++;
      return { ...finding, status: 'INSUFFICIENT' as const };
    }
    if (finding.status === 'SUPPORTED' && citedEvidence.length > 0) {
      if (parsedVersionConstraint) {
        const versionErr = hasVersionMismatch(parsedVersionConstraint, finding.scopeOrVersion, citedEvidence);
        if (versionErr) {
          errors.push(`Version constraint mismatch in finding ${finding.findingId}: ${versionErr}`);
        }
      }
      const evidenceText = citedEvidence
        .map((ev) => [ev.title, ev.locator, ev.excerpt ?? '', ev.entityId ?? ''].join(' '))
        .join(' ');
      const evidenceTokens = extractResearchSemanticTokens(evidenceText);
      const claimTokens = extractResearchSemanticTokens(`${finding.claim} ${finding.scopeOrVersion}`);
      if (evidenceTokens.size >= 2 && claimTokens.size >= 2) {
        const hasOverlap = scope.strictV2 ? hasResearchPredicateSupport(finding.claim, citedEvidence) : [...claimTokens].some((token) => evidenceTokens.has(token));
        if (!hasOverlap) {
          errors.push(`Unsupported semantic citation in finding ${finding.findingId}: claim lacks overlap with cited evidence`);
        }
      }
    }
    return finding;
  });

  if (result.status === 'COMPLETE' && evidence.length === 0 && !scope.allowEmptyEvidence) {
    errors.push('Cannot mark status COMPLETE with zero verified evidence');
  }

  if (result.comparisonMatrix) {
    for (const option of result.comparisonMatrix) {
      for (const refId of option.evidenceIds) {
        if (!evidenceById.has(refId)) {
          errors.push(`Fabricated comparisonMatrix evidenceId in ${option.optionName}: ${refId}`);
        } else {
          referencedEvidenceIds.add(refId);
        }
      }
      const hasNonUnknownRating = option.criteria.some((c) => c.rating !== 'UNKNOWN');
      if (hasNonUnknownRating && option.evidenceIds.length === 0) {
        errors.push(`comparisonMatrix option ${option.optionName} with non-UNKNOWN rating requires >= 1 evidenceId`);
      }
      if (scope.strictV2 && hasNonUnknownRating && option.evidenceIds.length > 0) {
        const cited = evidence.filter((item) => option.evidenceIds.includes(item.evidenceId));
        for (const criterion of option.criteria.filter((item) => item.rating !== 'UNKNOWN')) {
          if (!hasResearchPredicateSupport(criterion.assessment, cited)) {
            errors.push(`Unsupported comparisonMatrix assessment in ${option.optionName}: ${criterion.criterion}`);
          }
        }
        if (parsedVersionConstraint) {
          const mismatch = hasVersionMismatch(parsedVersionConstraint, option.optionName, cited);
          if (mismatch) errors.push(`Version constraint mismatch in comparisonMatrix ${option.optionName}: ${mismatch}`);
        }
      }
    }
  }

  let normalizedBlueprint = result.blueprint;
  if (normalizedBlueprint) {
    for (const stackItem of normalizedBlueprint.stackRecommendations) {
      for (const refId of stackItem.evidenceIds) {
        if (!evidenceById.has(refId)) {
          errors.push(`Fabricated blueprint stack evidenceId in ${stackItem.layer}: ${refId}`);
        } else {
          referencedEvidenceIds.add(refId);
        }
      }
      if (scope.strictV2 && stackItem.evidenceIds.length > 0) {
        const cited = evidence.filter((item) => stackItem.evidenceIds.includes(item.evidenceId));
        if (!hasResearchPredicateSupport(stackItem.fitRationale, cited)) {
          errors.push(`Unsupported blueprint stack rationale in ${stackItem.layer}`);
        }
        if (parsedVersionConstraint) {
          const mismatch = hasVersionMismatch(parsedVersionConstraint,
            `${stackItem.recommendedChoice} ${stackItem.recommendedVersionOrTier ?? ''}`, cited);
          if (mismatch) errors.push(`Version constraint mismatch in blueprint ${stackItem.layer}: ${mismatch}`);
        }
      }
    }
    if (normalizedBlueprint.databaseAndDataModel) {
      for (const refId of normalizedBlueprint.databaseAndDataModel.evidenceIds) {
        if (!evidenceById.has(refId)) {
          errors.push(`Fabricated blueprint databaseAndDataModel evidenceId: ${refId}`);
        } else {
          referencedEvidenceIds.add(refId);
        }
      }
      if (scope.strictV2 && normalizedBlueprint.databaseAndDataModel.evidenceIds.length > 0) {
        const database = normalizedBlueprint.databaseAndDataModel;
        const cited = evidence.filter((item) => database.evidenceIds.includes(item.evidenceId));
        if (!hasResearchPredicateSupport(database.storageStrategy, cited)) {
          errors.push('Unsupported blueprint database storage strategy');
        }
        if (parsedVersionConstraint) {
          const mismatch = hasVersionMismatch(parsedVersionConstraint, database.storageStrategy, cited);
          if (mismatch) errors.push(`Version constraint mismatch in blueprint database: ${mismatch}`);
        }
      }
    }

    normalizedBlueprint = {
      ...normalizedBlueprint,
      skillLinks: normalizedBlueprint.skillLinks.map((link) => {
        if (link.evidenceId) {
          const known = evidenceById.get(link.evidenceId);
          if (!known) {
            errors.push(`Fabricated blueprint skillLink evidenceId: ${link.evidenceId}`);
            return link;
          }
          referencedEvidenceIds.add(link.evidenceId);
          if (known.sourceKind === 'NEXEDU_PUBLIC'
            && known.entityId
            && (known.publishedAtOrVersion === 'SUPPORTED' || known.publishedAtOrVersion === 'PREVIEW')) {
            return {
              skillName: link.skillName,
              priority: link.priority,
              whyNeeded: link.whyNeeded,
              catalogStatus: known.publishedAtOrVersion === 'SUPPORTED' ? ('SUPPORTED' as const) : ('PREVIEW' as const),
              roadmapOrItemId: known.entityId,
              roadmapOrItemTitle: known.title,
              evidenceId: known.evidenceId,
            };
          }
          return {
            skillName: link.skillName,
            priority: link.priority,
            whyNeeded: link.whyNeeded,
            catalogStatus: 'EXTERNAL_ONLY' as const,
            evidenceId: known.evidenceId,
          };
        }
        return {
          skillName: link.skillName,
          priority: link.priority,
          whyNeeded: link.whyNeeded,
          catalogStatus: 'EXTERNAL_ONLY' as const,
        };
      }),
    };
  }

  if (result.status === 'COMPLETE') {
    if (scope.outputProfile?.includeComparisonMatrix || scope.researchMode === 'TECH_DECISION') {
      const hasComparativeFinding =
        normalizedFindings.some((f) => Boolean(f.candidateId)) || normalizedFindings.length >= 2;
      const hasBlueprintTradeoffs = Boolean(
        normalizedBlueprint?.stackRecommendations.some((s) => Boolean(s.alternativeChoice && s.tradeoffs.trim())),
      );
      const hasComparisonMatrix = (result.comparisonMatrix?.length ?? 0) >= 2;
      if (scope.outputProfile?.includeComparisonMatrix && !hasComparisonMatrix) {
        errors.push('Requested comparisonMatrix requires at least two options for COMPLETE');
      }
      if (!hasComparativeFinding && !hasBlueprintTradeoffs && !hasComparisonMatrix) {
        errors.push('TECH_DECISION COMPLETE requires comparative findings, comparisonMatrix, or alternatives/tradeoffs');
      }
    }
    if (scope.outputProfile?.includeArchitectureBlueprint || scope.researchMode === 'APP_BLUEPRINT') {
      if (!normalizedBlueprint || normalizedBlueprint.stackRecommendations.length === 0) {
        errors.push('APP_BLUEPRINT COMPLETE requires a structured blueprint with at least one stack recommendation');
      }
    }
    if (scope.strictV2) {
      if (demotedUncitedCount > 0) {
        errors.push(`strictV2 COMPLETE rejects uncited findings (demoted=${demotedUncitedCount})`);
      }
      const requiredQIds = scope.requiredQuestionIds ?? scope.allowedQuestionIds;
      for (const reqQId of requiredQIds) {
        const hasSupported = normalizedFindings.some(
          (f) => f.questionId === reqQId && (f.status === 'SUPPORTED' || f.status === 'CONFLICTING') && f.evidenceIds.length > 0,
        );
        if (!hasSupported) {
          errors.push(`strictV2 COMPLETE requires SUPPORTED or CONFLICTING cited finding for questionId=${reqQId}`);
        }
      }
      if (scope.researchMode === 'APP_BLUEPRINT' && (!normalizedBlueprint || !normalizedBlueprint.architectureOverview)) {
        errors.push('strictV2 APP_BLUEPRINT COMPLETE requires architectureOverview');
      }
      if ((scope.outputProfile?.includeSkillLinks || scope.researchMode === 'PROJECT_TO_SKILL') && (!normalizedBlueprint || normalizedBlueprint.skillLinks.length === 0)) {
        errors.push('strictV2 PROJECT_TO_SKILL COMPLETE requires skillLinks');
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // Strictly construct source summaries from server-issued evidence so absent optional fields stay omitted.
  const normalizedSourceIds = [...new Set([
    ...uniqueSources.map((src) => src.evidenceId),
    ...referencedEvidenceIds,
  ])];
  const maxAllowedSources = scope.strictV2 ? RESEARCH_GRAPH_V2_BOUNDS.maxSources : RESEARCH_BOUNDS.maxSources;
  if (normalizedSourceIds.length > maxAllowedSources) {
    errors.push(`Referenced evidence exceeds the maximum of ${maxAllowedSources} canonical sources`);
    return { valid: false, errors };
  }
  const normalizedSources = normalizedSourceIds.map((evidenceId) => {
    const known = evidenceById.get(evidenceId)!;
    return {
      evidenceId: known.evidenceId,
      publisherKey: known.publisherKey,
      title: known.title,
      ...(known.normalizedUrl ? { url: known.normalizedUrl } : {}),
      ...(known.entityId ? { entityId: known.entityId } : {}),
      retrievedAt: known.retrievedAt,
      ...(known.publishedAtOrVersion ? { publishedAtOrVersion: known.publishedAtOrVersion } : {}),
      rightsRef: known.rightsRef,
      ...(known.attribution ? { attribution: known.attribution, licenseUrl: known.licenseUrl } : {}),
    };
  });

  const extraLimitations =
    demotedUncitedCount > 0 && result.limitations.length < 8
      ? [...result.limitations, 'Một số nhận định chưa có nguồn trực tiếp trong tập bằng chứng được gắn nhãn Chưa đủ dữ liệu.']
      : result.limitations;
  const hasComparisonGap = scope.strictV2 && (scope.outputProfile?.includeComparisonMatrix || scope.researchMode === 'TECH_DECISION')
    && result.comparisonMatrix?.some(option => option.criteria.some(criterion => criterion.rating === 'UNKNOWN'));
  const normalizedStatus = result.status === 'COMPLETE' && hasComparisonGap ? 'PARTIAL' : result.status;

  return {
    valid: true,
    errors: [],
    normalizedResult: {
      ...result,
      status: normalizedStatus,
      findings: normalizedFindings.map((finding) => ({ ...finding, provenance: finding.evidenceIds.length > 0 && finding.status !== 'INSUFFICIENT' ? 'VERIFIED_SOURCE' as const : 'MODEL_KNOWLEDGE_UNVERIFIED' as const })),
      limitations: extraLimitations,
      ...(normalizedBlueprint ? { blueprint: normalizedBlueprint } : {}),
      sources: normalizedSources,
      ...(scope.strictV2 || result.reportMeta ? { reportMeta: { researchMode: scope.researchMode ?? result.reportMeta?.researchMode ?? 'GENERAL_RESEARCH',
        generatedAt: result.reportMeta?.generatedAt ?? result.asOf, ...result.reportMeta,
        ...(scope.outputProfile ? { outputProfile: scope.outputProfile } : {}),
        provenanceMode: normalizedSources.length === 0 ? 'MODEL_ONLY_ADVISORY' : normalizedStatus === 'COMPLETE' ? 'EVIDENCE_BACKED' : 'PARTIAL_EVIDENCE',
      } } : {}),
    },
  };
}

/** Validates an incremental V2 chunk artifact before merging it into durable journal state. */
export function validateResearchStepArtifactV2(
  artifact: ResearchStepArtifactV2,
  allowedEvidenceIds: ReadonlySet<string>,
  allowedQuestionIds: ReadonlySet<string>,
  evidence?: readonly ResearchEvidenceV1[],
  versionConstraint?: string,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const qId of artifact.questionIds) {
    if (!allowedQuestionIds.has(qId)) {
      errors.push(`Unknown questionId in step artifact: ${qId}`);
    }
  }
  for (const claim of artifact.claims) {
    if (!/[\p{L}\p{N}]/u.test(claim.statement)) {
      errors.push(`Claim ${claim.claimId} contains placeholder prose`);
    }
    if (!allowedQuestionIds.has(claim.questionId)) {
      errors.push(`Unknown claim questionId ${claim.questionId} in claim ${claim.claimId}`);
    }
    for (const evId of claim.evidenceIds) {
      if (!allowedEvidenceIds.has(evId)) {
        errors.push(`Unknown evidenceId ${evId} in claim ${claim.claimId}`);
      }
    }
    if (evidence && claim.status === 'SUPPORTED' && !hasResearchPredicateSupport(claim.statement, evidence.filter((item) => claim.evidenceIds.includes(item.evidenceId)))) {
      errors.push(`Unsupported predicate in claim ${claim.claimId}`);
    }
    if (evidence && versionConstraint && claim.status === 'SUPPORTED' && hasResearchEvidenceVersionMismatch(versionConstraint, evidence.filter((item) => claim.evidenceIds.includes(item.evidenceId)))) errors.push(`Version mismatch in claim ${claim.claimId}`);
    if (claim.status === 'SUPPORTED' && claim.evidenceIds.length === 0) {
      errors.push(`SUPPORTED claim ${claim.claimId} requires at least 1 evidenceId`);
    }
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true, errors: [] };
}
