export interface PersonalFollowChoiceSet {
  id: string;
  candidates: readonly { id: string }[];
}

export interface PersonalFollowChoiceResult {
  selectedChoices: Record<string, string>;
  invalidChoiceIds: string[];
}

export function validatePersonalFollowChoices(
  choiceSets: readonly PersonalFollowChoiceSet[],
  requestedChoices: Record<string, string>,
): PersonalFollowChoiceResult {
  const byId = new Map(choiceSets.map((choiceSet) => [choiceSet.id, new Set(choiceSet.candidates.map((candidate) => candidate.id))]));
  const selectedChoices: Record<string, string> = {};
  const invalidChoiceIds: string[] = [];

  for (const [choiceId, candidateId] of Object.entries(requestedChoices)) {
    const candidates = byId.get(choiceId);
    if (!candidates?.has(candidateId)) invalidChoiceIds.push(choiceId);
    else selectedChoices[choiceId] = candidateId;
  }

  return { selectedChoices, invalidChoiceIds };
}

export function readPersonalFollowChoices(
  searchParams: URLSearchParams,
  choiceSets: readonly PersonalFollowChoiceSet[],
): PersonalFollowChoiceResult {
  const requestedChoices: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    if (key.startsWith('choice.')) requestedChoices[key.slice('choice.'.length)] = value;
  }
  return validatePersonalFollowChoices(choiceSets, requestedChoices);
}

export function buildPersonalFollowHref(
  roadmapId: string,
  choiceSets: readonly PersonalFollowChoiceSet[],
  choices: Record<string, string>,
): string {
  const { selectedChoices } = validatePersonalFollowChoices(choiceSets, choices);
  const params = new URLSearchParams({ source: roadmapId });
  for (const [choiceId, candidateId] of Object.entries(selectedChoices)) params.set(`choice.${choiceId}`, candidateId);
  return `/my-roadmaps/new?${params.toString()}`;
}

export function buildPersonalFollowLoginHref(sourceId: string | undefined, choiceParams: Record<string, string>): string {
  const params = new URLSearchParams();
  if (sourceId) params.set('source', sourceId);
  for (const [key, value] of Object.entries(choiceParams)) {
    if (key.startsWith('choice.')) params.set(key, value);
  }
  const returnTo = `/my-roadmaps/new${params.size ? `?${params.toString()}` : ''}`;
  return `/login?returnTo=${encodeURIComponent(returnTo)}`;
}

export function sameSourcePersonalRoadmaps<T extends { sourceRoadmapId: string | null }>(sourceRoadmapId: string, entries: readonly T[]): T[] {
  return entries.filter((entry) => entry.sourceRoadmapId === sourceRoadmapId);
}

export function withPersonalFollowChoices(selectedChoices: Record<string, string>): { selectedChoices?: Record<string, string> } {
  return Object.keys(selectedChoices).length ? { selectedChoices } : {};
}

