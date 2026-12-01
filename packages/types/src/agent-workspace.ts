import { z } from 'zod';
const uuid = z.string().uuid();
const catalogId = z.string().regex(/^[a-z0-9][a-z0-9._-]{1,119}$/u).max(120);
const taskLocator = z.object({ requestId: uuid, turnId: uuid.optional(), taskId: uuid.optional() }).strict();
const companionLocator = taskLocator.extend({ kind: z.enum(['TURN', 'ROADMAP_ACTION']).optional() });
const proposalEdit = z.object({ taskId: uuid, taskRevision: z.number().int().positive(), operationId: uuid,
  proposalRevision: z.number().int().positive(), title: z.string().max(200),
  skillRoadmapIds: z.array(catalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length) }).strict();
const publicContextRef = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('PUBLIC_ROADMAP'), id: catalogId }).strict(),
  z.object({ kind: z.literal('SKILL_ROADMAP'), id: catalogId }).strict(),
]);

const workspaceDraftContentSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('COMPANION'), text: z.string().max(4_000), contextRefs: z.array(publicContextRef).min(1).max(5)
    .refine(refs => new Set(refs.map(ref => JSON.stringify(ref))).size === refs.length).optional(),
    conversationId: uuid.optional(), pendingSubmit: companionLocator.optional() }).strict(),
  z.object({ mode: z.literal('OPERATOR'), text: z.string().max(4_000),
    selectedSkillRoadmapIds: z.array(catalogId).min(1).max(3).refine(ids => new Set(ids).size === ids.length).optional(),
    taskId: uuid.optional(), proposalEdit: proposalEdit.optional(), pendingSubmit: taskLocator.optional() }).strict(),
]);
export const agentWorkspaceDraftContentSchema = workspaceDraftContentSchema.superRefine((value, context) => {
  if (value.mode === 'OPERATOR' && value.proposalEdit && value.taskId !== value.proposalEdit.taskId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['taskId'], message: 'Proposal edit must bind the selected task' });
  }
});
export type AgentWorkspaceDraftContent = z.infer<typeof agentWorkspaceDraftContentSchema>;

const checkRequestBytes = (value: unknown, context: z.RefinementCtx) => {
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > 16 * 1024) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Request exceeds byte limit' });
  }
};
const checkExpectedIdentity = (value: { expectedDraftId: string | null; expectedRevision: number }, context: z.RefinementCtx) => {
  if ((value.expectedDraftId === null) !== (value.expectedRevision === 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedRevision'], message: 'Draft identity and revision must agree' });
  }
};
const draftCas = { expectedDraftId: uuid.nullable(), expectedRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER), requestId: uuid };

export const saveAgentWorkspaceDraftInputSchema = z.object({
  ...draftCas, content: agentWorkspaceDraftContentSchema,
}).strict().superRefine(checkExpectedIdentity).superRefine(checkRequestBytes);
export type SaveAgentWorkspaceDraftInput = z.infer<typeof saveAgentWorkspaceDraftInputSchema>;

export const deleteAgentWorkspaceDraftInputSchema = z.object(draftCas).strict().superRefine(checkExpectedIdentity).superRefine(checkRequestBytes);
export type DeleteAgentWorkspaceDraftInput = z.infer<typeof deleteAgentWorkspaceDraftInputSchema>;

export const agentWorkspaceDraftViewSchema = z.object({ id: uuid, mode: z.enum(['COMPANION', 'OPERATOR']), revision: z.number().int().positive(),
  content: agentWorkspaceDraftContentSchema.nullable(), expiresAt: z.string().datetime({ offset: true }) }).strict();
export type AgentWorkspaceDraftView = z.infer<typeof agentWorkspaceDraftViewSchema>;

export const operatorTaskSummarySchema = z.object({ taskId: uuid, kind: z.string().min(1).max(80), status: z.string().min(1).max(40),
  revision: z.number().int().positive(), acceptedAt: z.string().datetime({ offset: true }), updatedAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }) }).strict();
export const operatorTaskListSchema = z.object({ items: z.array(operatorTaskSummarySchema).max(20), nextCursor: z.string().min(1).max(256).optional() }).strict();
export type OperatorTaskList = z.infer<typeof operatorTaskListSchema>;
