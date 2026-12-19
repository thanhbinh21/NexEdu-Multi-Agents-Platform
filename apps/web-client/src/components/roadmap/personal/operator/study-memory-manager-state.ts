import { z } from 'zod';

const studyMemoryItemSchema = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  topic: z.string().trim().min(1).max(240),
  observation: z.string().trim().min(1).max(2_000),
  observedAt: z.string().datetime({ offset: true }),
}).strict();

export const studyMemoryListSchema = z.object({
  items: z.array(studyMemoryItemSchema).max(50),
}).strict();

export type StudyMemoryItem = z.infer<typeof studyMemoryItemSchema>;

export function parseStudyMemoryItems(value: unknown): StudyMemoryItem[] | null {
  const parsed = studyMemoryListSchema.safeParse(value);
  return parsed.success ? parsed.data.items : null;
}

export function studyMemoryDeletePath(memory: Pick<StudyMemoryItem, 'id' | 'revision'>): string {
  const query = new URLSearchParams({ revision: String(memory.revision) });
  return `/api/learning-companion/memories/${encodeURIComponent(memory.id)}?${query.toString()}`;
}
