export type DraftAssistanceAbstentionSupportDto = {
  sourceId: string;
  version: string;
  locator?: string;
  quote: string;
};

export type DraftAssistanceAbstentionDto = {
  status: 'INSUFFICIENT_SOURCE' | 'SOURCE_CONFLICT';
  missingTopics: string[];
  conflicts: Array<{ topic: string; supports: DraftAssistanceAbstentionSupportDto[] }>;
};

export type DraftAssistanceActionOutcome = {
  success: boolean;
  code: number;
  message?: string;
  trace_id?: string;
};

export function shouldRotateDraftAssistanceRequestId(outcome: DraftAssistanceActionOutcome): boolean {
  if (outcome.success || outcome.code < 400) return false;
  if (outcome.code === 409 && /already in progress/i.test(outcome.message ?? '')) return false;
  return Boolean(outcome.trace_id?.trim());
}

type CreatorCitationSource = {
  sourceId: string;
  title: string;
  uri: string;
  version: string;
  locator?: string;
};

type CreatorCitation = {
  sourceId: string;
  version?: string;
  locator?: string;
};

export function safeCreatorSourceUri(uri: string): string | null {
  try {
    const parsed = new URL(uri);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveCreatorCitationSource(
  citation: CreatorCitation,
  sources: readonly unknown[],
): Omit<CreatorCitationSource, 'sourceId'> | null {
  const source = sources.map((value) => {
    const item = asRecord(value);
    if (!item || typeof item.sourceId !== 'string' || typeof item.title !== 'string' || !item.title.trim()
      || typeof item.uri !== 'string' || typeof item.version !== 'string' || !item.version.trim()
      || (item.locator !== undefined && typeof item.locator !== 'string')) return null;
    return {
      sourceId: item.sourceId,
      title: item.title,
      uri: item.uri,
      version: item.version,
      ...(typeof item.locator === 'string' ? { locator: item.locator } : {}),
    } satisfies CreatorCitationSource;
  }).find((item) => item?.sourceId === citation.sourceId);
  if (!source || (citation.version && citation.version !== source.version) || (citation.locator && citation.locator !== source.locator)) return null;
  const uri = safeCreatorSourceUri(source.uri);
  if (!uri) return null;
  return {
    title: source.title,
    uri,
    version: source.version,
    ...(source.locator ? { locator: source.locator } : {}),
  };
}

export function resolveUncoveredCreatorSources(
  sourceIds: readonly string[],
  sources: readonly { referenceId: string; title: string; version: string }[],
): Array<{ id: string; label: string }> {
  return [...new Set(sourceIds.filter((id) => /^[a-f0-9]{64}$/.test(id)))].map((id) => {
    const source = sources.find((item) => item.referenceId === id);
    return { id, label: source ? `${source.title} · ${source.version}` : `Nguồn ${id.slice(0, 12)}` };
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function parseAbstentionSupport(value: unknown): DraftAssistanceAbstentionSupportDto | null {
  const support = asRecord(value);
  if (!support || typeof support.sourceId !== 'string' || !/^[a-f0-9]{64}$/.test(support.sourceId)
    || typeof support.version !== 'string' || !support.version.trim()
    || typeof support.quote !== 'string' || !support.quote.trim()
    || (support.locator !== undefined && typeof support.locator !== 'string')) return null;
  return {
    sourceId: support.sourceId,
    version: support.version,
    ...(typeof support.locator === 'string' ? { locator: support.locator } : {}),
    quote: support.quote,
  };
}

export function parseSourceDigestAbstention(value: unknown): DraftAssistanceAbstentionDto | null {
  const envelope = asRecord(value);
  const abstention = asRecord(envelope?.abstention);
  if (!abstention || !Array.isArray(abstention.missingTopics) || !abstention.missingTopics.every((topic) => typeof topic === 'string')
    || !Array.isArray(abstention.conflicts)) return null;

  const conflicts: DraftAssistanceAbstentionDto['conflicts'] = [];
  for (const value of abstention.conflicts) {
    const conflict = asRecord(value);
    if (!conflict || typeof conflict.topic !== 'string' || !conflict.topic.trim() || !Array.isArray(conflict.supports)) return null;
    const supports = conflict.supports.map(parseAbstentionSupport);
    if (supports.length < 2 || supports.some((support) => support === null)) return null;
    const uniqueEvidence = new Set(supports.map((support) => `${support!.sourceId}\n${support!.quote}`));
    if (uniqueEvidence.size < 2) return null;
    conflicts.push({ topic: conflict.topic, supports: supports as DraftAssistanceAbstentionSupportDto[] });
  }

  if (abstention.status === 'INSUFFICIENT_SOURCE' && abstention.missingTopics.length > 0 && conflicts.length === 0) {
    return { status: abstention.status, missingTopics: abstention.missingTopics as string[], conflicts };
  }
  if (abstention.status === 'SOURCE_CONFLICT' && abstention.missingTopics.length === 0 && conflicts.length > 0) {
    return { status: abstention.status, missingTopics: [], conflicts };
  }
  return null;
}
