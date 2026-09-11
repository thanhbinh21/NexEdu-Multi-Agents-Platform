export const DETERMINISTIC_RETRIEVAL_GRADER_VERSION = 'deterministic-v1';
export const FIXED_RETRIEVAL_SCHEDULER_VERSION = 'fixed-v2';

export type RetrievalPurpose = 'PERSONAL' | 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME';

export function classifyRetrievalPurpose(input: { purpose?: unknown; outcomeItem?: boolean; hasCohort?: boolean }): RetrievalPurpose {
  if (input.purpose === 'PERSONAL' || input.purpose === 'TRAINING' || input.purpose === 'DELAYED_RECALL' || input.purpose === 'OUTCOME') return input.purpose;
  if (input.outcomeItem === true) return 'OUTCOME';
  if (input.hasCohort === true) return 'DELAYED_RECALL';
  return 'TRAINING';
}

export function deterministicRetrievalGrader(expectedAnswer: string | null | undefined, response: string) {
  if (!expectedAnswer?.trim()) return { isCorrect: false, serverGraded: false, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  return { isCorrect: normalize(response ?? '') === normalize(expectedAnswer), serverGraded: true, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
}

export function nextFixedRetrievalState(current: { intervalDays: number; repetitions: number; easeFactor: number }, isCorrect: boolean, now = new Date()) {
  const repetitionIndex = Math.max(0, Math.min(current.repetitions, 3));
  const intervalDays = isCorrect
    ? [1, 3, 7, 14][repetitionIndex]
    : 1;
  const repetitions = isCorrect ? current.repetitions + 1 : 0;
  return {
    intervalDays,
    repetitions,
    easeFactor: isCorrect ? current.easeFactor : Math.max(1.3, current.easeFactor - 0.2),
    dueAt: new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000),
    schedulerVersion: FIXED_RETRIEVAL_SCHEDULER_VERSION,
  };
}
