import { z } from 'zod';
import { ownerExecuteV2RequestSchema } from './ai-owner.js';

export const aiAgentJobSchema = z.object({
  kind: z.literal('RECONCILE_OWNER'),
  taskId: z.string().uuid(),
  operationId: z.string().uuid(),
  recoveryRevision: z.number().int().positive(),
  ownerRequest: ownerExecuteV2RequestSchema,
}).strict().superRefine((value, context) => {
  if (value.ownerRequest.taskId !== value.taskId || value.ownerRequest.operationId !== value.operationId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['ownerRequest'], message: 'Job must bind to its original Owner command' });
  }
});

export type AiAgentJob = z.infer<typeof aiAgentJobSchema>;
