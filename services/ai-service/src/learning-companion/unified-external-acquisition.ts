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
  searchPublisherIndex,
  type ResearchCandidateRef,
  type ResearchReaderDeps,
} from '../learning-research/research-source-reader.js';
import { buildAiContextPacket } from './unified-context.js';

export const UNIFIED_EXTERNAL_BOUNDS = {
  maxIndexGets: 2,
  maxSourceGets: 4,
  timeoutMs: 6_000,
  maxExcerptChars: 2_400,
} as const;

export type ExternalAcquisitionResult = {
  passages: AiContextPassageV2[];
  unsupportedUrls: string[];
  reason?: 'UNSUPPORTED_PUBLISHER' | 'NO_MATCH';
};

export function extractExternalUrls(text: string): string[] {
  return [...new Set([...text.matchAll(/https?:\/\/[^\s<>"')\]]+/giu)].map(match => match[0]))].slice(0, 8);
}

export function inferApprovedPublisherKeys(query: string): string[] {
  const lower = query.toLocaleLowerCase('en');
  const matched = new Set<string>();
  for (const rawUrl of extractExternalUrls(query)) {
    const approved = matchApprovedPublisherUrl(rawUrl, APPROVED_PUBLISHER_SCOPE_V2);
    if (approved) matched.add(approved.publisherKey);
  }
  for (const publisher of APPROVED_PUBLISHERS) {
    if (!publisher.allowProviderExport || !APPROVED_PUBLISHER_SCOPE_V2.includes(publisher.publisherKey)) continue;
    const hostHit = lower.includes(publisher.host.toLowerCase());
    const hintHit = (publisher.topicHints ?? []).some(hint => lower.includes(hint.toLowerCase()));
    const keyStem = publisher.publisherKey.replace(/-docs$|-standards$|-cheatsheets$|-rfc$/u, '');
    const stemHit = keyStem.length >= 3 && lower.includes(keyStem);
    if (hostHit || hintHit || stemHit) matched.add(publisher.publisherKey);
  }
  return [...matched].slice(0, 4);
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
  publisherKeys?: readonly string[];
  urls?: readonly string[];
  signal: AbortSignal;
  runExpiresAt: Date;
  deps?: ResearchReaderDeps;
}): Promise<ExternalAcquisitionResult> {
  const rawUrls = [...new Set([...(params.urls ?? []), ...extractExternalUrls(params.query)])];
  const approvedSeeds: string[] = [];
  const unsupportedUrls: string[] = [];
  for (const url of rawUrls) {
    if (matchApprovedPublisherUrl(url, APPROVED_PUBLISHER_SCOPE_V2)) approvedSeeds.push(url);
    else unsupportedUrls.push(url);
  }
  const explicitKeys = (params.publisherKeys ?? []).filter(key => APPROVED_PUBLISHER_SCOPE_V2.includes(key));
  const publisherFamilies = explicitKeys.length ? explicitKeys : inferApprovedPublisherKeys(params.query);
  if (!approvedSeeds.length && !publisherFamilies.length) {
    return {
      passages: [],
      unsupportedUrls,
      reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH',
    };
  }
  const plan: ResearchPlanV1 = {
    version: 1,
    queries: [params.query.trim().slice(0, 200) || 'official documentation'],
    publisherFamilies: publisherFamilies.length ? publisherFamilies : ['nodejs-docs'],
    clarificationNeeded: false,
    subQuestions: [],
  };
  let candidates: ResearchCandidateRef[] = [];
  try {
    candidates = await searchPublisherIndex(plan, {
      policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      maxIndexGets: approvedSeeds.length ? 0 : UNIFIED_EXTERNAL_BOUNDS.maxIndexGets,
      seeds: approvedSeeds,
    }, params.signal, params.deps);
  } catch {
    candidates = [];
  }
  if (!candidates.length) {
    return {
      passages: [],
      unsupportedUrls,
      reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH',
    };
  }
  const tokens = params.query.toLowerCase().split(/\s+/u).filter(t => t.length >= 2).slice(0, 8);
  const { evidence } = await collectResearchEvidence(candidates, {
    policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
    publisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
    maxWireBytes: 512 * 1024,
    maxDecodedBytes: 2 * 1024 * 1024,
    maxChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
    maxExcerptChars: UNIFIED_EXTERNAL_BOUNDS.maxExcerptChars,
    maxSourceGets: UNIFIED_EXTERNAL_BOUNDS.maxSourceGets,
    queryTokens: tokens,
    timeoutMs: UNIFIED_EXTERNAL_BOUNDS.timeoutMs,
  }, params.signal, params.deps);

  const passages = evidence
    .map(item => toExternalPassage(item, params.runExpiresAt))
    .filter((item): item is AiContextPassageV2 => item !== null)
    .slice(0, UNIFIED_EXTERNAL_BOUNDS.maxSourceGets);

  return {
    passages,
    unsupportedUrls,
    ...(passages.length === 0 ? { reason: unsupportedUrls.length ? 'UNSUPPORTED_PUBLISHER' : 'NO_MATCH' } : {}),
  };
}

export function rebuildPacketWithPassages(
  base: AiContextPacketV1,
  extraPassages: readonly AiAnyContextPassage[],
  selectAllForAnalysis = false,
): AiContextPacketV1 {
  const mergedPassages = [...base.passages];
  for (const candidate of extraPassages) {
    if (!mergedPassages.some(existing => existing.sourceRef.refId === candidate.sourceRef.refId)) {
      mergedPassages.push(candidate);
    }
  }
  const firstInternal = mergedPassages.find(p => p.sourceRef.sourceOwner === 'CATALOG');
  const firstExternal = mergedPassages.find(p => p.sourceRef.sourceOwner === 'EXTERNAL');
  const anchors = selectAllForAnalysis ? [firstInternal, firstExternal].filter((p): p is AiAnyContextPassage => Boolean(p)) : [];
  const orderedPassages = [...anchors, ...mergedPassages.filter(p => !anchors.includes(p))];
  const orderedIds = orderedPassages.map(passage => passage.sourceRef.refId);
  const selectedRefIds = selectAllForAnalysis
    ? orderedIds
    : [...new Set([...base.selectedRefIds, ...extraPassages.map(passage => passage.sourceRef.refId)])];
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
