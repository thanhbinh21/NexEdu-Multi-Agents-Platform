import { describe, expect, it } from 'vitest';
import { agentWorkspaceDraftContentSchema, saveAgentWorkspaceDraftInputSchema, operatorTaskListSchema } from '../src/agent-workspace.js';

describe('Agent workspace contracts', () => {
  it('accepts bounded mode-specific text and public references only', () => {
    expect(agentWorkspaceDraftContentSchema.safeParse({ mode: 'COMPANION', text: 'Help with SQL',
      contextRefs: [{ kind: 'SKILL_ROADMAP', id: 'skill.sql' }] }).success).toBe(true);
    expect(agentWorkspaceDraftContentSchema.safeParse({ mode: 'OPERATOR', text: 'Learn SQL', selectedSkillRoadmapIds: ['skill.sql'] }).success).toBe(true);
    expect(agentWorkspaceDraftContentSchema.safeParse({ mode: 'COMPANION', text: 'x', contextRefs: [{ kind: 'MY_ROADMAP', id: '11111111-1111-4111-8111-111111111111' }] }).success).toBe(false);
    expect(agentWorkspaceDraftContentSchema.safeParse({ mode: 'OPERATOR', text: 'x', selectedSkillRoadmapIds: ['skill.sql', 'skill.sql'] }).success).toBe(false);
    expect(agentWorkspaceDraftContentSchema.safeParse({ mode: 'OPERATOR', text: 'x', extra: 'transcript' }).success).toBe(false);
  });

  it('binds draft saves to a valid absent or current CAS identity', () => {
    const content = { mode: 'OPERATOR', text: 'Learn SQL' } as const;
    const requestId = '22222222-2222-4222-8222-222222222222';
    expect(saveAgentWorkspaceDraftInputSchema.safeParse({ expectedDraftId: null, expectedRevision: 0, requestId, content }).success).toBe(true);
    expect(saveAgentWorkspaceDraftInputSchema.safeParse({ expectedDraftId: null, expectedRevision: 1, requestId, content }).success).toBe(false);
    expect(saveAgentWorkspaceDraftInputSchema.safeParse({ expectedDraftId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0, requestId, content }).success).toBe(false);
  });

  it('persists a public Item selection while rejecting private roadmap Item references', () => {
    const content = { mode: 'COMPANION', text: '', contextRefs: [{ kind: 'ITEM', id: 'redis-data-structures' }] };
    expect(agentWorkspaceDraftContentSchema.safeParse(content).success).toBe(true);
    expect(agentWorkspaceDraftContentSchema.safeParse({ ...content,
      contextRefs: [{ ...content.contextRefs[0], roadmapId: '11111111-1111-4111-8111-111111111111' }],
    }).success).toBe(false);
  });

  it('persists an exact roadmap PREPARE body with its request and conversation binding', () => {
    const command = {
      requestId: '33333333-3333-4333-8333-333333333333',
      expectedRevision: 7,
      goal: 'Create a SQL roadmap',
      operatorConsent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true as const },
    };
    const content = { mode: 'COMPANION' as const, text: 'Create a SQL roadmap',
      conversationId: '44444444-4444-4444-8444-444444444444',
      pendingSubmit: { kind: 'ROADMAP_ACTION' as const, requestId: command.requestId, command } };
    expect(agentWorkspaceDraftContentSchema.safeParse(content).success).toBe(true);
    expect(agentWorkspaceDraftContentSchema.safeParse({ ...content,
      pendingSubmit: { ...content.pendingSubmit, command: { ...command, requestId: '55555555-5555-4555-8555-555555555555' } },
    }).success).toBe(false);
    expect(agentWorkspaceDraftContentSchema.safeParse({ ...content, conversationId: undefined }).success).toBe(false);
    expect(agentWorkspaceDraftContentSchema.safeParse({ ...content,
      pendingSubmit: { ...content.pendingSubmit, command: { ...command, injected: true } },
    }).success).toBe(false);
  });

  it('limits active task indexes to bounded safe summaries', () => {
    expect(operatorTaskListSchema.safeParse({ items: [{ taskId: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      revision: 2, acceptedAt: '2026-11-18T10:00:00.000Z', updatedAt: '2026-11-18T10:00:00.000Z', expiresAt: '2026-11-19T10:00:00.000Z' }] }).success).toBe(true);
    expect(operatorTaskListSchema.safeParse({ items: [{ taskId: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      revision: 2, acceptedAt: '2026-11-18T10:00:00.000Z', updatedAt: '2026-11-18T10:00:00.000Z', expiresAt: '2026-11-19T10:00:00.000Z', goal: 'private' }] }).success).toBe(false);
  });
});
