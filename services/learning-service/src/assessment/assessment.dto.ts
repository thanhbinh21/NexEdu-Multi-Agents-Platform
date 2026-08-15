import { z } from 'zod';

export const SubmitQuizDtoSchema = z.object({
  sessionId: z.string().uuid('Invalid sessionId format, must be UUID'),
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(50),
});

export type SubmitQuizDto = z.infer<typeof SubmitQuizDtoSchema>;

export const QuizHistoryQuerySchema = z.object({
  courseId: z.string().optional(),
  quizType: z.enum(['LESSON_CHECK', 'FINAL_COURSE']).optional(),
});

export type QuizHistoryQuery = z.infer<typeof QuizHistoryQuerySchema>;

export const CheckQuizPassedInternalQuerySchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  courseId: z.string().min(1, 'courseId is required'),
});

export type CheckQuizPassedInternalQuery = z.infer<typeof CheckQuizPassedInternalQuerySchema>;
