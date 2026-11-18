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
  requestedRefs?: AgentRoadmapEntityRefV1[];
  selectedRefs?: AgentRoadmapEntityRefV1[];
};

export type RequestedReadRefsResolution =
  | { kind: 'RESOLVED'; refs: AgentRoadmapEntityRefV1[] }
  | { kind: 'UNRESOLVED' }
  | { kind: 'NOT_APPLICABLE' };

type ReadViewResolution =
  | { kind: 'RESOLVED'; readView: CompanionReadViewV1; selectedRefs: AgentRoadmapEntityRefV1[]; requestedRefs?: AgentRoadmapEntityRefV1[] }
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

function candidateTitlePhrases(title: string): string[] {
  const phrases = new Set<string>();
  const full = normalizedPhrase(title);
  if (full.length >= 2) phrases.add(full);
  const parenMatch = /^([^(]+)\(([^)]+)\)/u.exec(title);
  if (parenMatch) {
    const base = normalizedPhrase(parenMatch[1]!);
    const alias = normalizedPhrase(parenMatch[2]!);
    if (base.length >= 2) phrases.add(base);
    if (alias.length >= 2) phrases.add(alias);
  }
  return [...phrases];
}

function matchedCandidatePhrase(text: string, title: string): { phrase: string; index: number } | undefined {
  const padded = ` ${text} `;
  for (const phrase of candidateTitlePhrases(title)) {
    const index = padded.indexOf(` ${phrase} `);
    if (index >= 0) return { phrase, index };
  }
  return undefined;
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
  for (const match of text.matchAll(/(?:^| )(?:the|number|option|roadmap|result|lo trinh|thu|so|cai|muc) (\d{1,2})(?:st|nd|rd|th)?(?= |$)/gu)) {
    found.push(Number(match[1]));
  }
  const unique = [...new Set(found)];
  return unique.length ? unique : undefined;
}

function isContinuation(text: string): boolean {
  return ['next', 'continue', 'please continue', 'tiep tuc'].includes(text) || [
    'next page', 'next results', 'show more', 'show more results', 'more results', 'continue results', 'continue list',
    'trang tiep', 'ket qua tiep theo', 'xem tiep', 'xem them', 'them ket qua',
  ].some((phrase) => hasPhrase(text, phrase));
}

function isDemonstrative(text: string): boolean {
  return [
    'that one', 'this one', 'that roadmap', 'this roadmap', 'that result', 'this result',
    'cai do', 'cai nay', 'lo trinh do', 'lo trinh nay', 'roadmap do', 'roadmap nay',
  ].some((phrase) => hasPhrase(text, phrase));
}

function isPluralSelection(text: string): boolean {
  return ['both', 'both roadmaps', 'both results', 'compare them', 'compare those', 'these roadmaps', 'those roadmaps',
    'ca hai', 'ca hai lo trinh', 'hai lo trinh do', 'so sanh hai lo trinh vua tim']
    .some((phrase) => hasPhrase(text, phrase));
}

function isComparisonRequest(text: string): boolean {
  return ['compare', 'comparison', 'versus', 'vs', 'difference between', 'differences between', 'so sanh', 'khac nhau']
    .some((phrase) => hasPhrase(text, phrase));
}

function comparisonAliases(text: string, view: CompanionReadViewV1): AgentRoadmapEntityRefV1[] | undefined {
  const clauses = normalizedPhrase(text).replace(/^(?:compare|comparison|so sanh)\b/u, ' ')
    .replace(/\b(?:my|the|roadmaps?|roadmap|skills?|lo trinh)\b/gu, ' ')
    .split(/\b(?:and|va|voi|versus|vs|v)\b/u).map((clause) => clause.trim()).filter(Boolean);
  if (clauses.length !== 2 || clauses.some((clause) => clause.length < 2)) return undefined;
  const matches = clauses.map((clause) => view.candidates.filter((candidate) =>
    candidateTitlePhrases(candidate.title).some((phrase) => hasPhrase(phrase, clause))));
  if (matches.some((candidates) => candidates.length !== 1) || matches[0]![0]!.id === matches[1]![0]!.id) return undefined;
  return matches.map(([candidate]) => candidateRef(candidate!));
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
  const named = candidates.flatMap(({ candidate, ref }) => {
    const match = matchedCandidatePhrase(normalizedText, candidate.title);
    return match ? [{ candidate, ref, match }] : [];
  }).sort((left, right) => left.match.index - right.match.index);
  if (isPluralSelection(normalizedText) && named.length < 2) {
    const selected = (priorRefs ?? []).flatMap((ref) => {
      const parsed = agentRoadmapEntityRefV1Schema.safeParse(ref);
      return parsed.success && candidates.some(({ ref: candidate }) => JSON.stringify(candidate) === JSON.stringify(parsed.data))
        ? [parsed.data] : [];
    });
    if (selected.length === 2) return { handled: true, selectedRefs: selected };
    if (selected.length === 1) return { handled: true, selectedRefs: undefined };
    return { handled: true, selectedRefs: candidates.length === 2 ? candidates.map(({ ref }) => ref) : undefined };
  }
  if (named.length) {
    const hasAmbiguousNameMatch = hasOverlappingPhraseMatches(normalizedText,
      named.map(({ match }) => match.phrase));
    return { handled: true, selectedRefs: named.length <= 2 && !hasAmbiguousNameMatch
      ? named.map(({ ref }) => ref) : undefined };
  }

  const ordinals = textOrdinals(text);
  if (ordinals) {
    if (view.candidateLedgerOmitted) return { handled: true, selectedRefs: undefined };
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

export function resolveRequestedReadRefs(text: string, view: CompanionReadViewV1): RequestedReadRefsResolution {
  const normalizedText = normalizedPhrase(text);
  const selection = selectRefs(normalizedText, view);
  const comparison = isComparisonRequest(normalizedText);
  const selectedRefs = selection.handled && selection.selectedRefs?.length === 2
    ? selection.selectedRefs : comparison ? comparisonAliases(normalizedText, view)
      : selection.handled ? selection.selectedRefs : undefined;
  if (!selection.handled && !comparison) return { kind: 'NOT_APPLICABLE' };
  if (!selectedRefs || comparison && selectedRefs.length !== 2) {
    return { kind: 'UNRESOLVED' };
  }
  return { kind: 'RESOLVED', refs: selectedRefs };
}

function candidateKey(candidate: CompanionReadViewV1['candidates'][number]): string {
  return `${candidate.type}:${candidate.id}`;
}

function refCandidateKey(ref: AgentRoadmapEntityRefV1): string {
  return `${ref.kind === 'MY_ROADMAP' ? 'MY_ROADMAP' : 'PUBLIC_ROADMAP'}:${ref.id}`;
}

export function mergeReadViewCandidateLedger(previous: CompanionReadViewV1 | undefined, current: CompanionReadViewV1,
  pinnedRefs: AgentRoadmapEntityRefV1[] = [], requestedText?: string): CompanionReadViewV1 {
  if (!previous || previous.searchCapability !== current.searchCapability || previous.queryFingerprint !== current.queryFingerprint) return current;
  const candidates = [...new Map([...previous.candidates, ...current.candidates].map((candidate) => [candidateKey(candidate), candidate])).values()];
  const omitted = previous.candidateLedgerOmitted === true || current.candidateLedgerOmitted === true || candidates.length > 20;
  if (!omitted) return { ...current, candidates };

  const requestSelection = requestedText ? selectRefs(normalizedPhrase(requestedText), { ...current, candidates }) : undefined;
  const selection = requestSelection?.handled ? requestSelection.selectedRefs ?? comparisonAliases(requestedText!, { ...current, candidates }) ?? []
    : requestedText ? comparisonAliases(requestedText, { ...current, candidates }) ?? [] : [];
  const pinned = new Set([...pinnedRefs, ...selection].map(refCandidateKey));
  const retained = new Set(candidates.filter((candidate) => pinned.has(candidateKey(candidate))).map(candidateKey));
  for (const candidate of current.candidates) {
    if (retained.size >= 20) break;
    retained.add(candidateKey(candidate));
  }
  return { ...current, candidates: candidates.filter((candidate) => retained.has(candidateKey(candidate))).slice(0, 20),
    candidateLedgerOmitted: true, complete: false };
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
  const eligible = input.priorTurns.find((prior) =>
    prior.actorId === input.actorId && prior.conversationId === input.conversationId);
  if (!eligible) return explicitFollowup ? { kind: 'UNRESOLVED' } : { kind: 'NOT_APPLICABLE' };
  const parsed = parsePriorTurn(eligible);
  if (!parsed) return explicitFollowup ? { kind: 'UNRESOLVED' } : { kind: 'NOT_APPLICABLE' };
  const priorSelectionRefs = isPluralSelection(text) && eligible.requestedRefs?.length
    ? eligible.requestedRefs : eligible.selectedRefs?.length ? eligible.selectedRefs : eligible.requestedRefs;
  const selection = selectRefs(text, parsed.readView, priorSelectionRefs);
  if (!selection.handled) return { kind: 'NOT_APPLICABLE' };
  if (!selection.selectedRefs) return { kind: 'UNRESOLVED' };
  const requestedRefs = selection.selectedRefs.length
    ? selection.selectedRefs
    : isContinuation(text) && eligible.requestedRefs?.length ? eligible.requestedRefs : undefined;
  if (requestedRefs?.some((ref) => !parsed.readView.candidates.some((candidate) =>
    JSON.stringify(candidateRef(candidate)) === JSON.stringify(ref)))) return { kind: 'UNRESOLVED' };
  try {
    if (!await input.revalidate(parsed.readView, parsed.searchArgs)) return { kind: 'UNRESOLVED' };
  } catch {
    return { kind: 'UNRESOLVED' };
  }
  return { kind: 'RESOLVED', readView: parsed.readView, selectedRefs: selection.selectedRefs,
    ...(requestedRefs ? { requestedRefs } : {}) };
}
