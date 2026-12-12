import { createHash } from 'node:crypto';
import type { AiAnyContextPassage, AiContextPacketV1, AiContextPassageV2, ResearchPlanV1 } from '@lms/types';
import {
  APPROVED_PUBLISHERS,
  APPROVED_PUBLISHER_SCOPE_V2,
  isResearchEvidenceProviderExportable,
  matchApprovedPublisherUrl,
  PUBLISHER_INDEX_POLICY_VERSION_V2,
} from '../learning-research/publisher-manifest.js';
import {
  collectResearchEvidence,
  matchingResearchTerms,
  searchPublisherIndex,
  selectBalancedCandidatesForQuestions,
  tokenizeResearchTermsV2,
  type ResearchCandidateRef,
  type ResearchReaderDeps,
} from '../learning-research/research-source-reader.js';
import { buildAiContextPacket } from './unified-context.js';

export const UNIFIED_EXTERNAL_BOUNDS = {
  maxIndexGets: 2,
  maxSourceGets: 4,
  timeoutMs: 6_000,
  maxExcerptChars: 3_200,
} as const;

export type ExternalAcquisitionResult = {
  passages: AiContextPassageV2[];
  unsupportedUrls: string[];
  reason?: 'UNSUPPORTED_PUBLISHER' | 'NO_MATCH';
};

const EXPLICIT_PUBLISHER_ALIASES: Record<string, readonly string[]> = {
  'postgresql-docs': ['postgresql', 'postgres', 'pg16', 'pg17', 'pg18', 'pg 16', 'pg 17', 'pg 18', 'generated columns'],
  'react-docs': ['react', 'reactjs', 'usestate', 'usereducer', 'useref', 'useeffect', 'usememo', 'usecallback', 'react hooks'],
  'nestjs-site-docs': ['nestjs', 'nest.js', 'multer', 'http adapter'],
  'kafka-docs': ['kafka', 'apache kafka'],
  'rabbitmq-docs': ['rabbitmq', 'rabbit mq', 'amqp', 'rabbitmq streams'],
  'fastapi-docs': ['fastapi'],
  'python-docs': ['python', 'virtualenv', 'venv', 'plistlib'],
  'nodejs-docs': ['nodejs', 'node.js'],
  'nextjs-docs': ['nextjs', 'next.js'],
  'spring-boot-docs': ['spring boot', 'spring-boot'],
  'docker-docs': ['docker', 'dockerfile'],
  'kubernetes-docs': ['kubernetes', 'k8s'],
  'sqlite-docs': ['sqlite'],
  'mdn-docs': ['mdn', 'css', 'dom', 'html', 'web api'],
  'w3c-standards': ['w3c', 'wcag'],
  'ietf-rfc': ['rfc', 'oauth', 'jwt'],
  'owasp-cheatsheets': ['owasp'],
  'floating-ui-docs': ['floating ui', 'floating-ui'],
  'duckdb-docs': ['duckdb'],
  'datafusion-docs': ['datafusion'],
};

function hasBoundaryTerm(lowerText: string, term: string): boolean {
  const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/gu, '\\$&').replace(/\s+/gu, '\\s+');
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'u').test(lowerText);
}

export function extractExternalUrls(text: string): string[] {
  const cleaned = [...text.matchAll(/https?:\/\/[^\s<>"')\]]+/giu)]
    .map(match => match[0].replace(/[.,;:!?'"\])}]+$/u, ''))
    .filter(Boolean);
  return [...new Set(cleaned)].slice(0, 8);
}

export function inferApprovedPublisherKeys(query: string): string[] {
  const lower = query.toLocaleLowerCase('en');
  const explicitMatched = new Set<string>();
  const hintMatched = new Set<string>();
  for (const rawUrl of extractExternalUrls(query)) {
    const approved = matchApprovedPublisherUrl(rawUrl, APPROVED_PUBLISHER_SCOPE_V2);
    if (approved) explicitMatched.add(approved.publisherKey);
  }
  for (const publisher of APPROVED_PUBLISHERS) {
    if (!publisher.allowProviderExport || !APPROVED_PUBLISHER_SCOPE_V2.includes(publisher.publisherKey)) continue;
    const hostHit = lower.includes(publisher.host.toLowerCase());
    const keyStem = publisher.publisherKey.replace(/-docs$|-standards$|-cheatsheets$|-rfc$|-site-docs$/u, '');
    const stemHit = keyStem.length >= 3 && hasBoundaryTerm(lower, keyStem);
    const aliasHit = (EXPLICIT_PUBLISHER_ALIASES[publisher.publisherKey] ?? []).some(alias => hasBoundaryTerm(lower, alias));
    if (hostHit || stemHit || aliasHit) {
      explicitMatched.add(publisher.publisherKey);
      continue;
    }
    const hintHit = (publisher.topicHints ?? []).some(hint => hasBoundaryTerm(lower, hint));
    if (hintHit) hintMatched.add(publisher.publisherKey);
  }
  if (explicitMatched.has('nestjs-site-docs')) explicitMatched.delete('nestjs-docs');
  const merged = [...explicitMatched];
  if (merged.length < 2) {
    for (const key of hintMatched) {
      if (!merged.includes(key)) merged.push(key);
    }
  }
  if (merged.includes('nestjs-site-docs')) {
    return merged.filter(key => key !== 'nestjs-docs').slice(0, 4);
  }
  return merged.slice(0, 4);
}

function deterministicExternalUuid(normalizedUrl: string): string {
  const hex = createHash('sha256').update(normalizedUrl).digest('hex');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

function toExternalPassage(
  evidence: Awaited<ReturnType<typeof collectResearchEvidence>>['evidence'][number],
  runExpiresAt: Date,
): AiContextPassageV2 | null {
  const normalizedUrl = evidence.normalizedUrl;
  if (!normalizedUrl || !isResearchEvidenceProviderExportable(evidence, Date.now(), APPROVED_PUBLISHER_SCOPE_V2)) return null;
  const matched = matchApprovedPublisherUrl(normalizedUrl, APPROVED_PUBLISHER_SCOPE_V2);
  const publisher = APPROVED_PUBLISHERS.find(entry => entry.publisherKey === evidence.publisherKey);
  if (!matched || !publisher?.allowProviderExport) return null;
  const fetchedAt = evidence.retrievedAt;
  const fetchedMs = Date.parse(fetchedAt);
  if (!Number.isFinite(fetchedMs)) return null;
  const maxAllowedMs = Math.min(runExpiresAt.getTime(), fetchedMs + publisher.defaultFreshnessTtlMs);
  if (maxAllowedMs <= Date.now()) return null;
  const expiresAt = new Date(maxAllowedMs).toISOString();
  const refId = deterministicExternalUuid(normalizedUrl);
  const sectionLocator = `ext.${createHash('sha256').update(normalizedUrl).digest('hex').slice(0, 16)}`;
  const excerptText = (evidence.excerpt ?? '').trim();
  const text = `${evidence.title ? `${evidence.title}\n` : ''}${excerptText}`.trim().slice(0, UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars);
  if (!text) return null;
  return {
    sourceRef: {
      schemaVersion: 2,
      refId,
      sourceOwner: 'EXTERNAL',
      entityId: evidence.publisherKey,
      sectionLocator,
      contentFingerprint: evidence.contentHash,
      publisherKey: evidence.publisherKey,
      rightsRef: matched.rightsRef,
      normalizedUrl: matched.normalizedUrl,
      fetchedAt,
      expiresAt,
    },
    rights: {
      schemaVersion: 1,
      accessScope: 'PUBLIC',
      exportScope: 'APPROVED',
      releaseStage: 'CONTENT',
      fetchedAt,
      expiresAt,
    },
    text,
  };
}

export async function acquireApprovedExternalEvidence(params: {
  query: string;
  queries?: readonly string[];
  subQuestions?: readonly string[];
  coverageNeeds?: readonly { subject: string; criterion: string }[];
  publisherKeys?: readonly string[];
  urls?: readonly string[];
  excludeUrls?: ReadonlySet<string>;
  signal: AbortSignal;
  runExpiresAt: Date;
  deps?: ResearchReaderDeps;
}): Promise<ExternalAcquisitionResult> {
  const coverageByQuestion = new Map((params.coverageNeeds ?? []).map(need => [`${need.subject} ${need.criterion}`.trim(), need]));
  const combinedQueryText = [params.query, ...(params.queries ?? []), ...(params.subQuestions ?? []), ...coverageByQuestion.keys()].join('\n');
  const rawUrls = [...new Set([...(params.urls ?? []), ...extractExternalUrls(combinedQueryText)])];
  const approvedSeeds: string[] = [];
  const seedPublishers = new Set<string>();
  const unsupportedUrls: string[] = [];
  for (const url of rawUrls) {
    const matched = matchApprovedPublisherUrl(url, APPROVED_PUBLISHER_SCOPE_V2);
    if (matched) {
      approvedSeeds.push(url);
      seedPublishers.add(matched.publisherKey);
    } else unsupportedUrls.push(url);
  }
  const explicitKeys = (params.publisherKeys ?? []).filter(key => APPROVED_PUBLISHER_SCOPE_V2.includes(key));
  const publisherFamilies = explicitKeys.length ? explicitKeys : inferApprovedPublisherKeys(combinedQueryText);
  if (!approvedSeeds.length && !publisherFamilies.length) {
    return {
      passages: [],
      unsupportedUrls,
      reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH',
    };
  }
  const explicitLines = [
    ...(params.queries ?? []),
    ...(params.subQuestions ?? []),
    ...params.query.split(/\r?\n+/u).reverse(),
  ]
    .map(q => q.trim().slice(0, 200))
    .filter(Boolean);
  const queries = [...new Set(explicitLines)].slice(0, 4);
  if (!queries.length) queries.push('official documentation');
  const evidenceNeeds = [...new Set((coverageByQuestion.size ? [...coverageByQuestion.keys()] : params.subQuestions ?? []).map(q => q.trim()).filter(Boolean))]
    .map((question, idx) => ({ questionId: `sq-${idx}`, question, desiredEvidenceKind: 'MANUAL' as const }));
  const subQuestions = evidenceNeeds.slice(0, 4).map(need => ({ ...need, question: need.question.slice(0, 400) }));
  const effectiveFamilies = publisherFamilies.length ? publisherFamilies : [...seedPublishers];
  const allowedFamilies = new Set([...effectiveFamilies, ...seedPublishers]);
  const plan: ResearchPlanV1 = {
    version: 1,
    queries,
    publisherFamilies: effectiveFamilies,
    clarificationNeeded: false,
    subQuestions,
  };
  let usedIndexGets = 0;
  const needsIndexDiscovery = publisherFamilies.some(family => !seedPublishers.has(family));
  const maxIndexGets = UNIFIED_EXTERNAL_BOUNDS.maxIndexGets;
  let candidates: ResearchCandidateRef[] = [];
  try {
    candidates = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxIndexGets,
      seeds: approvedSeeds,
      ...(params.excludeUrls?.size ? { excludeUrls: params.excludeUrls } : {}),
      onIndexGet: () => { usedIndexGets++; },
    }, params.signal, params.deps);
  } catch {
    candidates = [];
  }
  candidates = candidates.filter(candidate => allowedFamilies.has(candidate.publisherKey));
  if (!candidates.length) {
    return {
      passages: [],
      unsupportedUrls,
      reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH',
    };
  }
  const technicalIdentifiers = (combinedQueryText.match(/\b[A-Za-z0-9]+(?:[_.-][A-Za-z0-9]+)+\b|\b[A-Z]{2,}[A-Za-z0-9_]*\b|\b(?:1[4-9]|2\d|\d+\.\d+)\b/gu) ?? [])
    .map(t => t.toLowerCase());
  const tokensV2 = tokenizeResearchTermsV2(combinedQueryText);
  const fallbackTokens = combinedQueryText.toLowerCase().split(/\s+/u).filter(t => t.length >= 2);
  const tokens = [...new Set([...technicalIdentifiers, ...tokensV2, ...fallbackTokens])];
  const seedUrlSet = new Set(approvedSeeds
    .map(u => matchApprovedPublisherUrl(u, APPROVED_PUBLISHER_SCOPE_V2)?.normalizedUrl)
    .filter((u): u is string => Boolean(u)));
  const explicitSeedMode = Boolean(params.urls?.length && seedUrlSet.size > 0 && !needsIndexDiscovery);
  const balancedPool = evidenceNeeds.length > 1
    ? selectBalancedCandidatesForQuestions(
        candidates,
        evidenceNeeds,
        Math.max(UNIFIED_EXTERNAL_BOUNDS.maxSourceGets * 2, candidates.length),
        params.excludeUrls,
        PUBLISHER_INDEX_POLICY_VERSION_V2,
      )
    : candidates;
  const highestDiscoveredScore = balancedPool.reduce(
    (max, candidate) => seedUrlSet.has(candidate.normalizedUrl) ? max : Math.max(max, candidate.score),
    0,
  );
  const balancedCandidates = [
    ...balancedPool
      .filter(c => seedUrlSet.has(c.normalizedUrl))
      .map(c => ({ ...c, score: Math.max(c.score, highestDiscoveredScore + 1) })),
    ...balancedPool.filter(c => !seedUrlSet.has(c.normalizedUrl)),
  ];
  const hasGapOpportunity = !explicitSeedMode && evidenceNeeds.length > 1
    && (candidates.length > UNIFIED_EXTERNAL_BOUNDS.maxSourceGets || usedIndexGets < maxIndexGets);
  const firstPassLimit = hasGapOpportunity
    ? Math.max(1, UNIFIED_EXTERNAL_BOUNDS.maxSourceGets - 1)
    : UNIFIED_EXTERNAL_BOUNDS.maxSourceGets;
  const firstPass = await collectResearchEvidence(balancedCandidates, {
    policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
    publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
    maxWireBytes: 512 * 1024,
    maxDecodedBytes: 2 * 1024 * 1024,
    maxChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
    maxExcerptChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
    maxSourceGets: firstPassLimit,
    preserveCandidateOrder: evidenceNeeds.length > 1,
    ...(params.excludeUrls?.size ? { excludeUrls: params.excludeUrls } : {}),
    queryTokens: tokens,
    timeoutMs: UNIFIED_EXTERNAL_BOUNDS.timeoutMs,
  }, params.signal, params.deps);

  const collected = [...firstPass.evidence];
  const remainingSourceGets = UNIFIED_EXTERNAL_BOUNDS.maxSourceGets - firstPass.sourceGets;
  const remainingIndexGets = maxIndexGets - usedIndexGets;
  if (remainingSourceGets > 0 && evidenceNeeds.length > 1 && !params.signal.aborted) {
    const uncoveredQuestions = evidenceNeeds.filter(sq => {
      const need = coverageByQuestion.get(sq.question);
      const sqTokens = tokenizeResearchTermsV2(need?.criterion ?? sq.question).filter(t => t.length >= 2);
      if (!sqTokens.length) return false;
      const requiredHits = Math.min(2, sqTokens.length);
      return !collected.some(ev => {
        const hay = `${ev.normalizedUrl} ${ev.title} ${ev.excerpt}`.toLowerCase();
        const subjectTerms = need?.subject.toLowerCase().match(/[a-z0-9]+/gu) ?? [];
        const matchesSubject = subjectTerms.every(term => /^\d/u.test(term)
          ? new RegExp(`(?:^|[^a-z0-9])${term}(?:[^a-z0-9]|$)`, 'u').test(hay)
          : matchingResearchTerms(hay, [term]).has(term));
        return matchesSubject && matchingResearchTerms(ev.excerpt ?? '', sqTokens).size >= requiredHits;
      });
    });
    if (uncoveredQuestions.length > 0) {
      const excludeUrls = new Set<string>([
        ...(params.excludeUrls ?? []),
        ...(firstPass.attemptedUrls ?? []),
        ...firstPass.evidence.map(e => e.normalizedUrl).filter((u): u is string => Boolean(u)),
        ...firstPass.failedUrls,
      ]);
      let gapPool = candidates.filter(c => !excludeUrls.has(c.normalizedUrl));
      if (gapPool.length === 0 && remainingIndexGets > 0) {
        try {
          const extraCandidates = await searchPublisherIndex({
            ...plan,
            queries: uncoveredQuestions.map(q => q.question.slice(0, 160)).slice(0, 4),
            subQuestions: uncoveredQuestions.slice(0, 4).map(q => ({ ...q, question: q.question.slice(0, 400) })),
          }, {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
            publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
            maxIndexGets: remainingIndexGets,
            excludeUrls,
          }, params.signal, params.deps);
          gapPool = extraCandidates.filter(c => allowedFamilies.has(c.publisherKey) && !excludeUrls.has(c.normalizedUrl));
        } catch {
          gapPool = [];
        }
      }
      const gapCandidates = selectBalancedCandidatesForQuestions(
        gapPool,
        uncoveredQuestions,
        remainingSourceGets,
        excludeUrls,
        PUBLISHER_INDEX_POLICY_VERSION_V2,
      );
      if (gapCandidates.length > 0) {
        const gapPass = await collectResearchEvidence(gapCandidates, {
          policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
          publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
          maxWireBytes: 512 * 1024,
          maxDecodedBytes: 2 * 1024 * 1024,
          maxChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
          maxExcerptChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
          maxSourceGets: remainingSourceGets,
          preserveCandidateOrder: true,
          excludeUrls,
          queryTokens: tokens,
          timeoutMs: UNIFIED_EXTERNAL_BOUNDS.timeoutMs,
        }, params.signal, params.deps);
        for (const item of gapPass.evidence) {
          if (!collected.some(existing => existing.contentHash === item.contentHash || existing.normalizedUrl === item.normalizedUrl)) {
            collected.push(item);
          }
        }
      }
    }
  }

  const passages = collected
    .map(item => toExternalPassage(item, params.runExpiresAt))
    .filter((item): item is AiContextPassageV2 => item !== null)
    .slice(0, UNIFIED_EXTERNAL_BOUNDS.maxSourceGets);

  return {
    passages,
    unsupportedUrls,
    ...(passages.length === 0 ? { reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH' } : {}),
  };
}

function passageIdentityKey(passage: AiAnyContextPassage): string {
  const ref = passage.sourceRef;
  const docId = ref.sourceOwner === 'EXTERNAL' ? ref.normalizedUrl : ref.entityId;
  return `${ref.sourceOwner}:${docId}:${ref.contentFingerprint}:${ref.sectionLocator}`;
}

const SUBJECT_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'compare', 'comparison', 'what', 'how', 'why', 'when', 'where', 'which',
  'so', 'giai', 'phan', 'tich', 'tim', 'hay', 'xin', 'cho', 'voi', 'nhu', 've', 'khi',
]);

function extractGoalSubjectEntities(goal: string): string[] {
  const matches = goal.match(/\b(?:[A-Z][A-Za-z0-9+#.-]{1,}|[a-z]+(?:[A-Z][a-z0-9]*)+)\b/gu) ?? [];
  return [...new Set(matches
    .map(m => m.toLocaleLowerCase('en'))
    .filter(m => m.length >= 2 && !SUBJECT_STOPWORDS.has(m)))];
}

function passageMatchesSubject(passage: AiAnyContextPassage, subjectEntities: readonly string[], subjectTokens: readonly string[]): boolean {
  const hay = `${passage.sourceRef.entityId} ${passage.text ?? ''}`.toLocaleLowerCase('en');
  if (subjectEntities.length > 0) return subjectEntities.some(entity => hay.includes(entity));
  if (!subjectTokens.length) return true;
  return subjectTokens.some(tok => hay.includes(tok));
}

export function rebuildPacketWithPassages(
  base: AiContextPacketV1,
  extraPassages: readonly AiAnyContextPassage[],
  selectAllForAnalysis = false,
): AiContextPacketV1 {
  const selectedSet = new Set(base.selectedRefIds);
  const subjectEntities = selectAllForAnalysis ? extractGoalSubjectEntities(base.goal) : [];
  const subjectTokens = selectAllForAnalysis
    ? tokenizeResearchTermsV2(base.goal).filter(tok => tok.length >= 3 && !SUBJECT_STOPWORDS.has(tok))
    : [];
  const basePassages = selectAllForAnalysis && extraPassages.length > 0
    ? base.passages.filter(p => selectedSet.has(p.sourceRef.refId) || passageMatchesSubject(p, subjectEntities, subjectTokens))
    : [...base.passages];
  const mergedPassages: AiAnyContextPassage[] = [];
  const seenRefIds = new Set<string>();
  const seenIdentityKeys = new Set<string>();
  for (const candidate of [...basePassages, ...extraPassages]) {
    const idKey = passageIdentityKey(candidate);
    if (seenRefIds.has(candidate.sourceRef.refId)) continue;
    if (selectAllForAnalysis && seenIdentityKeys.has(idKey)) continue;
    seenRefIds.add(candidate.sourceRef.refId);
    seenIdentityKeys.add(idKey);
    mergedPassages.push(candidate);
  }
  const firstInternal = mergedPassages.find(p => p.sourceRef.sourceOwner === 'CATALOG');
  const firstExternal = mergedPassages.find(p => p.sourceRef.sourceOwner === 'EXTERNAL');
  const anchors = selectAllForAnalysis ? [firstInternal, firstExternal].filter((p): p is AiAnyContextPassage => Boolean(p)) : [];
  const orderedPassages = [...anchors, ...mergedPassages.filter(p => !anchors.includes(p))];
  const orderedIds = orderedPassages.map(passage => passage.sourceRef.refId);
  const selectedRefIds = selectAllForAnalysis
    ? orderedIds
    : [...new Set([...base.selectedRefIds, ...extraPassages.map(passage => passage.sourceRef.refId)])].filter(id => orderedIds.includes(id));
  const baseCreatedMs = Date.parse(base.createdAt);
  const maxFetchedMs = mergedPassages.reduce((max, passage) => {
    const fetchedMs = Date.parse(passage.rights.fetchedAt);
    return Number.isFinite(fetchedMs) && fetchedMs > max ? fetchedMs : max;
  }, Number.isFinite(baseCreatedMs) ? baseCreatedMs : 0);
  const createdAt = maxFetchedMs > 0 ? new Date(maxFetchedMs).toISOString() : base.createdAt;
  return buildAiContextPacket({
    ownerId: base.ownerId,
    conversationId: base.conversationId,
    turnId: base.turnId,
    runId: base.runId,
    purpose: base.purpose,
    dataClass: base.dataClass ?? 'GENERAL',
    goal: base.goal,
    constraints: base.constraints,
    preferenceRefs: base.preferenceRefs,
    personalization: base.personalization,
    sourceMode: base.sourceMode,
    sourceProjection: base.sourceProjection,
    queryPurpose: base.queryPurpose,
    selectedSources: base.selectedSources,
    passages: orderedPassages,
    selectedRefIds,
    candidateOrder: orderedIds,
    ...(selectedRefIds.length ? { selectionRevision: base.selectionRevision ?? 1 } : {}),
    ownerState: base.ownerState,
    allowedCapabilities: base.allowedCapabilities,
    preOmissions: base.omissions,
    policyVersion: base.policyVersion,
    termsVersion: base.termsVersion,
    profileVersion: base.profileVersion,
    consentRevision: base.consentRevision,
    createdAt,
    expiresAt: base.expiresAt,
  });
}
