export const DETERMINISTIC_RETRIEVAL_GRADER_VERSION = 'deterministic-v1';
export const FIXED_RETRIEVAL_SCHEDULER_VERSION = 'fixed-v2';

export type RetrievalPurpose = 'PERSONAL' | 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME';

export function classifyRetrievalPurpose(input: { purpose?: unknown; outcomeItem?: boolean; hasCohort?: boolean }): RetrievalPurpose {
  if (input.purpose === 'PERSONAL' || input.purpose === 'TRAINING' || input.purpose === 'DELAYED_RECALL' || input.purpose === 'OUTCOME') return input.purpose;
  if (input.outcomeItem === true) return 'OUTCOME';
  if (input.hasCohort === true) return 'DELAYED_RECALL';
  return 'TRAINING';
}

const VIETNAMESE_STOP_WORDS = new Set([
  'khi', 'va', 'và', 'cua', 'của', 'de', 'để', 'cho', 'o', 'ở', 'voi', 'với', 'trong',
  'no', 'nó', 'can', 'cần', 'thay', 'vi', 'vì', 'nen', 'nên', 'cac', 'các', 'duoc', 'được',
  'mot', 'một', 'co', 'có', 'thanh', 'thành', 'la', 'là', 'nhung', 'nhưng', 'cung', 'cũng',
  'do', 'đó', 'nay', 'này', 'thi', 'thì', 'ma', 'mà', 'ra', 'lai', 'lại', 'neu', 'nếu',
  'nhu', 'như', 'tu', 'từ', 'theo', 'nhieu', 'nhiều',
]);

export function normalizeRetrievalText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[‐-―−]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.,;:!?/\\()\[\]{}"'—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractKeywords(text: string): string[] {
  const norm = normalizeRetrievalText(text);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length >= 2 && !VIETNAMESE_STOP_WORDS.has(w));
}

export function deterministicRetrievalGrader(expectedAnswer: string | null | undefined, response: string) {
  if (!expectedAnswer?.trim()) return { isCorrect: false, serverGraded: false, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
  const normResponse = normalizeRetrievalText(response ?? '');
  if (!normResponse) return { isCorrect: false, serverGraded: true, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };

  let candidates: string[] = [];
  try {
    const parsed = JSON.parse(expectedAnswer);
    if (Array.isArray(parsed)) candidates = parsed.map((item) => String(item));
  } catch {}

  if (candidates.length === 0) {
    if (expectedAnswer.includes('|')) {
      candidates = expectedAnswer.split('|').map((c) => c.trim()).filter(Boolean);
    } else {
      candidates = [expectedAnswer];
    }
  }

  for (const candidate of candidates) {
    const normCand = normalizeRetrievalText(candidate);
    if (normResponse === normCand) {
      return { isCorrect: true, serverGraded: true, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
    }
  }

  for (const candidate of candidates) {
    const expectedKeywords = extractKeywords(candidate);
    if (expectedKeywords.length >= 3) {
      const responseWords = new Set(extractKeywords(normResponse));
      const matchedCount = expectedKeywords.filter((kw) => responseWords.has(kw)).length;
      const coverage = matchedCount / expectedKeywords.length;
      if (coverage >= 0.70) {
        return { isCorrect: true, serverGraded: true, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
      }
    }
  }

  return { isCorrect: false, serverGraded: true, graderVersion: DETERMINISTIC_RETRIEVAL_GRADER_VERSION };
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
