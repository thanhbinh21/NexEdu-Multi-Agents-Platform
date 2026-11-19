import { describe, expect, it } from 'vitest';
import { AiProviderRegistry } from '../../../src/infrastructure/llm/provider-registry.js';

const registry = new AiProviderRegistry();
const profile = { model: 'gemini-3.5-flash-lite', policyVersion: 'policy-v1', maxOutputTokens: 128,
  maxPromptBytes: 24_000, maxInputTokens: 8_000 } as any;
const baseInput = {
  reviewedGoal: 'Learn SQL', toolSchemas: [{ name: 'search_skills' }], sourceRefs: [], policyVersion: 'policy-v1',
};

function systemPrompt(checkpoint: unknown) {
  const prepared = registry.prepare({ purpose: 'operator-decision', inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL',
    input: { ...baseInput, checkpoint }, options: { maxOutputTokens: 128 } } as any, profile);
  return String(JSON.parse(prepared.generationBody).systemInstruction?.parts?.[0]?.text ?? '');
}

describe('Operator refinement prompt projection', () => {
  it('adds exact refinement semantics only when §18 requirements or a selected preference is projected', () => {
    const guidance = 'A title-only rename preserves the exact ordered Skill IDs.';
    const requirementsPrompt = systemPrompt({ observations: [], requirements: {
      originalGoal: 'Learn SQL', userInputs: [{ id: 'goal', text: 'Learn SQL' }],
    } });
    const selectedPrompt = systemPrompt({ observations: [], selectedSkillRoadmapIds: ['roadmap.sql'] });
    const legacyPrompt = systemPrompt({ observations: [] });

    expect(requirementsPrompt).toContain(guidance);
    expect(requirementsPrompt).toContain('every still-active learner constraint');
    expect(selectedPrompt).toContain(guidance);
    expect(legacyPrompt).not.toContain(guidance);
  });
});
