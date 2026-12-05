import { z } from 'zod';

const uuid = z.string().uuid();
const catalogId = z.string().regex(/^(?!__proto__$|constructor$|prototype$)[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const revision = z.number().int().min(1).max(2_147_483_647);
export const agentReadCursorV1Schema = z.string().min(1).max(512);
const cursor = agentReadCursorV1Schema;
const queryText = z.string().max(200);
const limit = z.number().int().min(1).max(20).default(10);

const publicRoadmapReadArgsBaseSchema = z.object({
  query: queryText.optional(),
  kind: z.enum(['ROLE_BASED', 'SKILL_BASED']).optional(),
  status: z.enum(['PREVIEW', 'SUPPORTED']).optional(),
  cursor: cursor.optional(),
  limit,
}).strict();
export const agentPublicRoadmapReadArgsV1Schema = publicRoadmapReadArgsBaseSchema;
export type AgentPublicRoadmapReadArgsV1 = z.infer<typeof agentPublicRoadmapReadArgsV1Schema>;
export const agentPublicRoadmapReadQueryV1Schema = publicRoadmapReadArgsBaseSchema.extend({ version: z.literal(1) }).strict();
export type AgentPublicRoadmapReadQueryV1 = z.infer<typeof agentPublicRoadmapReadQueryV1Schema>;

const ownedRoadmapReadArgsBaseSchema = z.object({
  query: queryText.optional(),
  itemQuery: queryText.optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'ALL']).default('ACTIVE'),
  cursor: cursor.optional(),
  limit,
}).strict();
export const agentOwnedRoadmapReadArgsV1Schema = ownedRoadmapReadArgsBaseSchema;
export type AgentOwnedRoadmapReadArgsV1 = z.infer<typeof agentOwnedRoadmapReadArgsV1Schema>;
export const agentOwnedRoadmapReadQueryV1Schema = ownedRoadmapReadArgsBaseSchema.extend({ version: z.literal(1) }).strict();
export type AgentOwnedRoadmapReadQueryV1 = z.infer<typeof agentOwnedRoadmapReadQueryV1Schema>;

export const agentRoadmapReadQueryV1Schema = z.union([agentPublicRoadmapReadQueryV1Schema, agentOwnedRoadmapReadQueryV1Schema]);
export type AgentRoadmapReadQueryV1 = z.infer<typeof agentRoadmapReadQueryV1Schema>;

const roadmapDetailArgsBaseSchema = z.object({
  cursor: cursor.optional(),
  limit: z.number().int().min(1).max(30).default(10),
  projection: z.enum(['OVERVIEW', 'FOCUSED']).optional(),
}).strict();
export const agentRoadmapDetailArgsV1Schema = roadmapDetailArgsBaseSchema;
export type AgentRoadmapDetailArgsV1 = z.infer<typeof agentRoadmapDetailArgsV1Schema>;
export const agentRoadmapDetailQueryV1Schema = roadmapDetailArgsBaseSchema.extend({ version: z.literal(1) }).strict();
export type AgentRoadmapDetailQueryV1 = z.infer<typeof agentRoadmapDetailQueryV1Schema>;
export const agentPublicRoadmapDetailArgsV1Schema = agentRoadmapDetailArgsV1Schema.extend({ roadmapId: catalogId }).strict();
export type AgentPublicRoadmapDetailArgsV1 = z.infer<typeof agentPublicRoadmapDetailArgsV1Schema>;
export const agentOwnedRoadmapDetailArgsV1Schema = agentRoadmapDetailArgsV1Schema.extend({ roadmapId: uuid }).strict();
export type AgentOwnedRoadmapDetailArgsV1 = z.infer<typeof agentOwnedRoadmapDetailArgsV1Schema>;

export const companionReadCallV1Schema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('search_public_roadmaps'), args: agentPublicRoadmapReadArgsV1Schema }).strict(),
  z.object({ name: z.literal('read_public_roadmap'), args: agentPublicRoadmapDetailArgsV1Schema }).strict(),
  z.object({ name: z.literal('search_owned_roadmaps'), args: agentOwnedRoadmapReadArgsV1Schema }).strict(),
  z.object({ name: z.literal('read_owned_roadmap'), args: agentOwnedRoadmapDetailArgsV1Schema }).strict(),
]);
export type CompanionReadCallV1 = z.infer<typeof companionReadCallV1Schema>;

export const companionReadCallsV1Schema = z.array(companionReadCallV1Schema).min(1).max(2)
  .refine((calls) => new Set(calls.map((call) => JSON.stringify(call))).size === calls.length, 'READ calls must be independent');
export type CompanionReadCallsV1 = z.infer<typeof companionReadCallsV1Schema>;
