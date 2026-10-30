import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { COMPANION_BOUNDS, companionPracticeViewSchema, type CompanionGenerationResult, type CompanionPracticeView } from '@lms/types';

const text = (max: number) => z.string().min(1).max(max).refine(value => value.trim().length > 0);
const questionSchema = z.object({
  kind: z.enum(['MCQ', 'SHORT_ANSWER']), prompt: text(800), options: z.array(text(300)).length(4).optional(),
  answer: z.union([z.number().int().min(0).max(3), text(1000)]), hint: text(500), explanation: text(1500),
  citationRefs: z.array(z.string().uuid()).max(COMPANION_BOUNDS.passages),
}).strict().superRefine((question, context) => {
  if (question.kind === 'MCQ' ? !question.options || typeof question.answer !== 'number'
    : question.options !== undefined || typeof question.answer !== 'string') {
    context.addIssue({code: 'custom', message: 'Invalid answer or options for question kind'});
  }
  if (question.options && new Set(question.options.map(option => option.trim().toLowerCase())).size !== 4) {
    context.addIssue({code: 'custom', path: ['options'], message: 'MCQ options must be distinct'});
  }
});
const resultSchema = z.object({questions: z.array(questionSchema).min(1).max(5), groundingStatus: z.literal('GENERAL')}).strict();
export type CompanionPracticeResult = {
  questions: Array<{id: string; kind: 'MCQ' | 'SHORT_ANSWER'; prompt: string; options?: Array<{id: string; text: string}>;
    answer: string; hint: string; explanation: string; citationRefs: string[]}>;
  groundingStatus: 'GENERAL'; requestedCount: number;
};
export type CompanionPracticeGenerationResult = {
  practice: CompanionPracticeResult;
  truncated?: boolean;
  usage: CompanionGenerationResult['usage'];
  dispatch: CompanionGenerationResult['dispatch'];
};
export type PracticeReveals = Partial<Record<string, 'HINT' | 'EXPLANATION'>>;

const storedQuestionSchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['MCQ', 'SHORT_ANSWER']),
  prompt: text(800),
  options: z.array(z.object({id: z.string().uuid(), text: text(300)}).strict()).length(4).optional(),
  answer: text(1000),
  hint: text(500),
  explanation: text(1500),
  citationRefs: z.array(z.string().uuid()).max(COMPANION_BOUNDS.passages),
}).strict().superRefine((question, context) => {
  if ((question.kind === 'MCQ') !== !!question.options
    || (question.kind === 'MCQ' && (!question.options?.some(option => option.id === question.answer)
      || new Set(question.options.map(option => option.text.trim().toLowerCase())).size !== 4))) {
    context.addIssue({code: 'custom', message: 'Stored practice answer must match its question kind and options'});
  }
  if (question.citationRefs.length) context.addIssue({code: 'custom', path: ['citationRefs'], message: 'General practice cannot contain citations'});
  if (question.options && new Set(question.options.map(option => option.id)).size !== 4) {
    context.addIssue({code: 'custom', path: ['options'], message: 'Stored option IDs must be unique'});
  }
});

const storedPracticeSchema = z.object({
  questions: z.array(storedQuestionSchema).min(1).max(5),
  groundingStatus: z.literal('GENERAL'),
  requestedCount: z.number().int().min(1).max(5),
}).strict().superRefine((practice, context) => {
  if (practice.questions.length > practice.requestedCount) {
    context.addIssue({code: 'custom', path: ['questions'], message: 'Stored practice exceeds requested count'});
  }
  if (new Set(practice.questions.map(question => question.id)).size !== practice.questions.length) {
    context.addIssue({code: 'custom', path: ['questions'], message: 'Stored question IDs must be unique'});
  }
  const total = practice.questions.reduce((sum, question) => sum + question.prompt.length + question.hint.length
    + question.explanation.length + question.answer.length + (question.options?.reduce((n, option) => n + option.text.length, 0) ?? 0), 0);
  if (total > COMPANION_BOUNDS.answerChars) {
    context.addIssue({code: 'custom', path: ['questions'], message: 'Stored practice exceeds aggregate bounds'});
  }
});

export function parseStoredCompanionPractice(value: unknown): CompanionPracticeResult {
  return storedPracticeSchema.parse(value);
}

export function parseCompanionPractice(value: unknown, settings: {count: number; format: 'MCQ' | 'SHORT_ANSWER'}): CompanionPracticeResult {
  const request = z.object({count: z.number().int().min(1).max(5), format: z.enum(['MCQ', 'SHORT_ANSWER'])}).strict().parse(settings);
  const parsed = resultSchema.parse(value);
  if (parsed.questions.length > request.count || parsed.questions.some(question => question.kind !== request.format || question.citationRefs.length)) {
    throw new Error('Practice count, format or citations do not match the request');
  }
  const total = parsed.questions.reduce((sum, question) => sum + Array.from(question.prompt + question.hint + question.explanation
    + String(question.answer) + (question.options ?? []).join('')).length, 0);
  if (total > COMPANION_BOUNDS.answerChars) throw new Error('Practice exceeds aggregate bounds');
  return {groundingStatus: 'GENERAL', requestedCount: request.count, questions: parsed.questions.map(question => {
    const {options: rawOptions, ...fields} = question;
    const options = rawOptions?.map(option => ({id: randomUUID(), text: option}));
    return {...fields, id: randomUUID(), ...(options ? {options} : {}),
      answer: typeof question.answer === 'number' ? options![question.answer]!.id : question.answer};
  })};
}

export function projectCompanionPractice(result: CompanionPracticeResult, reveals: PracticeReveals): CompanionPracticeView {
  return companionPracticeViewSchema.parse({label: 'Luyện tập AI — không phải đánh giá chính thức',
    requestedCount: result.requestedCount, actualCount: result.questions.length,
    questions: result.questions.map(question => {
      const stage: 'QUESTION' | 'HINT' | 'EXPLANATION' = reveals[question.id] ?? 'QUESTION';
      return {id: question.id, kind: question.kind, prompt: question.prompt, ...(question.options ? {options: question.options} : {}),
        citationRefs: question.citationRefs, revealedStage: stage,
        ...(stage !== 'QUESTION' ? {hint: question.hint} : {}),
        ...(stage === 'EXPLANATION' ? {answer: question.answer, explanation: question.explanation} : {})};
    })});
}
