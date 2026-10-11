import { z } from 'zod';

export const COMMUNITY_POST_TYPES = ['QUESTION', 'DISCUSSION'] as const;
export type CommunityPostType = (typeof COMMUNITY_POST_TYPES)[number];

const querySchema = z.object({
  search: z.string().trim().max(120).optional(),
  topic: z.string().trim().min(1).max(80).optional(),
  contextType: z.enum(['COURSE', 'NEWS']).optional(),
  contextId: z.string().trim().min(1).max(120).optional(),
  type: z.enum(COMMUNITY_POST_TYPES).optional(),
  sort: z.enum(['latest', 'active', 'unanswered']).default('latest'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CommunityListQuery = z.infer<typeof querySchema>;

export function parseCommunityListQuery(value: unknown): CommunityListQuery | null {
  const parsed = querySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function normalizeCommunityTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return [...new Set(
    tags
      .filter((tag): tag is string => typeof tag === 'string')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
  )].slice(0, 5);
}

export function normalizeCommunityText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= maxLength ? text : null;
}
