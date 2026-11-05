import {
  agentOwnedRoadmapReadArgsV1Schema,
  agentPublicRoadmapReadArgsV1Schema,
  agentRoadmapEntityRefV1Schema,
  companionReadViewV1Schema,
  normalizeRoadmapSearchText,
  type AgentOwnedRoadmapReadArgsV1,
  type AgentPublicRoadmapReadArgsV1,
  type AgentRoadmapEntityRefV1,
  type CompanionReadViewV1,
} from '@lms/types';

export type PriorReadSearchArgs = AgentPublicRoadmapReadArgsV1 | AgentOwnedRoadmapReadArgsV1;
export type PriorReadTurn = {
  actorId: string;
  conversationId: string;
  readView: CompanionReadViewV1;
  searchArgs: PriorReadSearchArgs;
  selectedRefs?: AgentRoadmapEntityRefV1[];
};

type ReadViewResolution =
  | { kind: 'RESOLVED'; readView: CompanionReadViewV1; selectedRefs: AgentRoadmapEntityRefV1[] }
  | { kind: 'UNRESOLVED' }
  | { kind: 'NOT_APPLICABLE' };

type ContinuityInput = {
  text: string;
  actorId: string;
  conversationId: string;
  priorTurns: PriorReadTurn[];
  revalidate: (readView: CompanionReadViewV1, searchArgs: PriorReadSearchArgs) => Promise<boolean> | boolean;
};

type Selection = { handled: false } | { handled: true; selectedRefs: AgentRoadmapEntityRefV1[] | undefined };

function normalizedPhrase(value: string): string {
  return normalizeRoadmapSearchText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function hasPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

function hasOverlappingPhraseMatches(text: string, phrases: string[]): boolean {
  const paddedText = ` ${text} `;
  const matches = phrases.flatMap((phrase, phraseIndex) => {
    const paddedPhrase = ` ${phrase} `;
    const spans: Array<{ phraseIndex: number; start: number; end: number }> = [];
    let offset = 0;
    while (true) {
      const match = paddedText.indexOf(paddedPhrase, offset);
      if (match < 0) break;
      spans.push({ phraseIndex, start: match + 1, end: match + phrase.length + 1 });
      offset = match + 1;
    }
    return spans;
  });
  return matches.some((left, index) => matches.slice(index + 1).some((right) =>
    left.phraseIndex !== right.phraseIndex && left.start < right.end && right.start < left.end));
}

function candidateRef(candidate: CompanionReadViewV1['candidates'][number]): AgentRoadmapEntityRefV1 {
  return candidate.type === 'MY_ROADMAP'
    ? { kind: 'MY_ROADMAP', id: candidate.id }
    : { kind: candidate.kind === 'SKILL_BASED' ? 'SKILL_ROADMAP' : 'PUBLIC_ROADMAP', id: candidate.id };
}

function textOrdinals(text: string): number[] | undefined {
  const ordinals: Array<[string, number]> = [
    ['first', 1], ['1st', 1], ['thu nhat', 1], ['dau tien', 1],
    ['second', 2], ['2nd', 2], ['thu hai', 2],
    ['third', 3], ['3rd', 3], ['thu ba', 3],
    ['fourth', 4], ['4th', 4], ['thu tu', 4],
    ['fifth', 5], ['5th', 5], ['thu nam', 5],
    ['sixth', 6], ['6th', 6], ['thu sau', 6],
    ['seventh', 7], ['7th', 7], ['thu bay', 7],
    ['eighth', 8], ['8th', 8], ['thu tam', 8],
    ['ninth', 9], ['9th', 9], ['thu chin', 9],
    ['tenth', 10], ['10th', 10], ['thu muoi', 10],
  ];
  const found = ordinals.filter(([phrase]) => hasPhrase(text, phrase)).map(([, ordinal]) => ordinal);
  if (hasPhrase(text, 'first two') || hasPhrase(text, 'two first')) found.push(1, 2);
  for (const match of text.matchAll(/(?:^| )(?:the|number|option|roadmap|result|lo trinh|thu|so) (\d{1,2})(?:st|nd|rd|th)?(?= |$)/gu)) {
    found.push(Number(match[1]));
  }
  const unique = [...new Set(found)];
  return unique.length ? unique : undefined;
}

function isContinuation(text: string): boolean {
  return [
    'next', 'next page', 'next results', 'show more', 'show more results', 'more results', 'continue', 'continue results', 'continue list',
    'trang tiep', 'ket qua tiep theo', 'xem tiep', 'xem them', 'them ket qua', 'tiep tuc',
  ].some((phrase) => hasPhrase(text, phrase));
}

function isDemonstrative(text: string): boolean {
  return [
    'that one', 'this one', 'that roadmap', 'this roadmap', 'that result', 'this result', 'it',
    'cai do', 'cai nay', 'lo trinh do', 'lo trinh nay', 'roadmap do', 'roadmap nay',
  ].some((phrase) => hasPhrase(text, phrase));
}

function isPluralSelection(text: string): boolean {
  return ['both', 'both roadmaps', 'both results', 'compare them', 'compare those', 'these roadmaps', 'those roadmaps',
    'ca hai', 'ca hai lo trinh', 'hai lo trinh do'].some((phrase) => hasPhrase(text, phrase));
}

function isExplicitFollowup(text: string): boolean {
  return isContinuation(text) || textOrdinals(text) !== undefined || isDemonstrative(text) || isPluralSelection(text);
}

function selectRefs(text: string, view: CompanionReadViewV1, priorRefs?: AgentRoadmapEntityRefV1[]): Selection {
  if (isContinuation(text)) {
    return { handled: true, selectedRefs: !view.complete && view.nextCursor ? [] : undefined };
  }

  const candidates = view.candidates.map((candidate) => ({ candidate, ref: candidateRef(candidate) }));
  const normalizedText = normalizedPhrase(text);
  const named = candidates.filter(({ candidate }) => {
    const title = normalizedPhrase(candidate.title);
    return title.length >= 2 && hasPhrase(normalizedText, title);
  });
  if (named.length) {
    const hasAmbiguousNameMatch = hasOverlappingPhraseMatches(normalizedText,
      named.map(({ candidate }) => normalizedPhrase(candidate.title)));
    return { handled: true, selectedRefs: named.length <= 2 && !hasAmbiguousNameMatch
      ? named.map(({ ref }) => ref) : undefined };
  }

  const ordinals = textOrdinals(text);
  if (ordinals) {
    const selected = ordinals.map((ordinal) => candidates[ordinal - 1]?.ref);
    return { handled: true, selectedRefs: selected.every(Boolean) && selected.length <= 2
      ? selected as AgentRoadmapEntityRefV1[] : undefined };
  }

  if (isPluralSelection(normalizedText)) {
    const selected = (priorRefs ?? []).flatMap((ref) => {
      const parsed = agentRoadmapEntityRefV1Schema.safeParse(ref);
      return parsed.success && candidates.some(({ ref: candidate }) => JSON.stringify(candidate) === JSON.stringify(parsed.data))
        ? [parsed.data] : [];
    });
    if (selected.length === 2) return { handled: true, selectedRefs: selected };
    if (selected.length === 1) return { handled: true, selectedRefs: undefined };
    return { handled: true, selectedRefs: candidates.length === 2 ? candidates.map(({ ref }) => ref) : undefined };
  }

  if (isDemonstrative(normalizedText)) {
    const selected = (priorRefs ?? []).flatMap((ref) => {
      const parsed = agentRoadmapEntityRefV1Schema.safeParse(ref);
      return parsed.success && candidates.some(({ ref: candidate }) => JSON.stringify(candidate) === JSON.stringify(parsed.data))
        ? [parsed.data] : [];
    });
    if (selected.length > 0 && selected.length <= 2) return { handled: true, selectedRefs: selected };
    return { handled: true, selectedRefs: candidates.length === 1 ? [candidates[0]!.ref] : undefined };
  }

  return { handled: false };
}

function parsePriorTurn(turn: PriorReadTurn): { readView: CompanionReadViewV1; searchArgs: PriorReadSearchArgs } | undefined {
  const view = companionReadViewV1Schema.safeParse(turn.readView);
  if (!view.success) return undefined;
  const args = view.data.searchCapability === 'search_owned_roadmaps'
    ? agentOwnedRoadmapReadArgsV1Schema.safeParse(turn.searchArgs)
    : agentPublicRoadmapReadArgsV1Schema.safeParse(turn.searchArgs);
  return args.success ? { readView: view.data, searchArgs: args.data } : undefined;
}

export async function resolvePriorReadView(input: ContinuityInput): Promise<ReadViewResolution> {
  const text = normalizedPhrase(input.text);
  const explicitFollowup = isExplicitFollowup(text);
  const eligible = [...input.priorTurns].reverse().find((prior) =>
    prior.actorId === input.actorId && prior.conversationId === input.conversationId);
  if (!eligible) return explicitFollowup ? { kind: 'UNRESOLVED' } : { kind: 'NOT_APPLICABLE' };
  const parsed = parsePriorTurn(eligible);
  if (!parsed) return explicitFollowup ? { kind: 'UNRESOLVED' } : { kind: 'NOT_APPLICABLE' };
  const selection = selectRefs(text, parsed.readView, eligible.selectedRefs);
  if (!selection.handled) return { kind: 'NOT_APPLICABLE' };
  if (!selection.selectedRefs) return { kind: 'UNRESOLVED' };
  try {
    if (!await input.revalidate(parsed.readView, parsed.searchArgs)) return { kind: 'UNRESOLVED' };
  } catch {
    return { kind: 'UNRESOLVED' };
  }
  return { kind: 'RESOLVED', readView: parsed.readView, selectedRefs: selection.selectedRefs };
}
