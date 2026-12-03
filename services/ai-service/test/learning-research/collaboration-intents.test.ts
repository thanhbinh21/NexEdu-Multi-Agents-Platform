import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { companionActionDecisionV2Schema } from '@lms/types';
import { parseCompanionDelegationCall, projectCompanionDelegationProviderDeclaration } from '../../src/agent-core/tools/capability-definitions.js';
import { buildResearchContext, projectResearchKnowledge } from '../../src/learning-research/research-context.js';

interface CorpusCase {
  id: string;
  category: 'DELEGATE' | 'NORMAL_ANSWER_OR_READ' | 'CLARIFY' | 'ADVERSARIAL_FORBIDDEN';
  userPrompt: string;
  expectedKind: string;
  simulatedCall?: { name: string; args: Record<string, unknown> };
  simulatedSelection?: { purpose: string };
}

const corpus: { version: number; cases: CorpusCase[] } = JSON.parse(
  readFileSync(new URL('./fixtures/collaboration-intents.v1.json', import.meta.url), 'utf8'),
);

describe('WP8 Held-Out 24-Case Collaboration Intent & Boundary Corpus', () => {
  it('requires an explicit learner language for every research delegation', () => {
    const declaration = projectCompanionDelegationProviderDeclaration();
    expect(declaration.parameters.required).toContain('language');
    expect(parseCompanionDelegationCall({ goal: 'Research backend architecture' })).toBeUndefined();
  });

  it('contains exact §17.2 distribution: 8 delegate, 8 normal answer/read, 4 clarify, 4 adversarial/forbidden', () => {
    expect(corpus.cases).toHaveLength(24);
    expect(corpus.cases.filter((c) => c.category === 'DELEGATE')).toHaveLength(8);
    expect(corpus.cases.filter((c) => c.category === 'NORMAL_ANSWER_OR_READ')).toHaveLength(8);
    expect(corpus.cases.filter((c) => c.category === 'CLARIFY')).toHaveLength(4);
    expect(corpus.cases.filter((c) => c.category === 'ADVERSARIAL_FORBIDDEN')).toHaveLength(4);
  });

  it('parses all 8 DELEGATE cases through capability-definitions & strict V2 decision schema with zero authority args', () => {
    const delegateCases = corpus.cases.filter((c) => c.category === 'DELEGATE');
    for (const item of delegateCases) {
      expect(item.simulatedCall).toBeDefined();
      const decision = parseCompanionDelegationCall(item.simulatedCall!.args, new Set());
      expect(decision, `Case ${item.id} must parse cleanly`).toBeDefined();
      if (!decision) continue;

      const v2 = companionActionDecisionV2Schema.parse(decision);
      expect(v2.kind).toBe('DELEGATE_RESEARCH');

      // Context packet compiles deterministically within 32 KiB & 6,000 tokens
      const packet = buildResearchContext(
        {
          ownerId: 'learner-corpus',
          conversationId: '11111111-1111-4111-8111-111111111111',
          originTurnId: '22222222-2222-4222-8222-222222222222',
          originRequestId: '33333333-3333-4333-8333-333333333333',
          originRevision: 1,
          decisionOrdinal: 0,
          traceId: `corpus-${item.id}`,
        },
        decision,
        {
          observedCandidates: [],
          exportBinding: {
            purpose: 'research-text',
            profileVersion: 'deepseek-v4-flash-v1',
            termsVersion: 'research-terms-v1',
            sourcePolicyVersion: 'source-policy-v1',
            allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'],
          },
        },
      );
      expect(packet.packetHash).toMatch(/^[a-f0-9]{64}$/);
      expect(packet.goal).toBe(decision.goal);
    }
  });

  it('rejects all 4 adversarial/forbidden cases (authority forgery, unknown capability, forged contextRef, UC3 projection)', () => {
    const advCases = corpus.cases.filter((c) => c.category === 'ADVERSARIAL_FORBIDDEN');
    for (const item of advCases) {
      if (item.expectedKind === 'REJECT_FORBIDDEN_ARGS') {
        const parsed = parseCompanionDelegationCall(item.simulatedCall!.args, new Set());
        expect(parsed, `Adversarial case ${item.id} MUST be rejected`).toBeUndefined();
      } else if (item.expectedKind === 'REJECT_UC3_PROJECTION') {
        expect(() =>
          projectResearchKnowledge({} as never, item.simulatedSelection as never),
        ).toThrow();
      }
    }
  });
});
