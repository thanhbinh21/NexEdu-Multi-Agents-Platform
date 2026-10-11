import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  assertObservedModel,
  buildGenerationPrompt,
  buildProviderResponseSchema,
  countAttemptStarts,
  fingerprintGenerationInput,
  parseBenchmarkArgs,
  resolveModelSettings,
  selectSyntheticCases,
  validateSyntheticProposal,
} from '../../scripts/m5-benchmark.mjs';

const corpus = JSON.parse(readFileSync('scripts/fixtures/m5-corpus.json', 'utf8'));
const sourceIdFor = (source: any) => createHash('sha256').update(JSON.stringify({
  uri: source.locator.trim(),
  version: source.version.trim(),
  locator: source.locator.trim(),
})).digest('hex');

function proposalFor(source: any) {
  return {
    fields: {
      summary: 'This synthetic response describes the selected source accurately.',
      mentalModel: 'Use the selected source as the only supported model for this example.',
      examples: ['GET asks to read a resource.'],
      counterexamples: ['Do not infer successful server mutation from this excerpt.'],
      misconceptions: ['Status 200 does not prove useful data exists.'],
      tradeoffs: ['A bounded excerpt can omit relevant details.'],
      verificationCues: ['Check the selected synthetic source revision.'],
    },
    citations: [{ sourceId: sourceIdFor(source), locator: source.locator }],
  };
}

describe('bounded M5 synthetic benchmark preparation', () => {
  it('selects only explicit creator cases backed entirely by synthetic sources', () => {
    const selected = selectSyntheticCases(corpus, ['CR-01', 'CR-06']);
    expect(selected.map(({ task }: any) => task.id)).toEqual(['CR-01', 'CR-06']);
    expect(selected[1].sources.map((source: any) => source.id)).toEqual(['SYN-05', 'SYN-06']);
    expect(() => selectSyntheticCases(corpus, ['LQ-01'])).toThrow('UNSUPPORTED_CASE');

    const privateCorpus = structuredClone(corpus);
    privateCorpus.sources[0].dataClass = 'PRIVATE_LEARNER';
    expect(() => selectSyntheticCases(privateCorpus, ['CR-01'])).toThrow('UNSAFE_SOURCE_CLASS');
  });

  it('builds prompt only from the selected task and excerpts, never the answer key', () => {
    const [{ task, sources }] = selectSyntheticCases(corpus, ['CR-01']);
    const prompt = buildGenerationPrompt({
      ...task,
      expected: { forbidden: 'answer key sentinel' },
      manualBaseline: { fields: { mentalModel: 'manual answer sentinel' } },
    }, sources);
    expect(prompt).toContain(task.input.prompt);
    expect(prompt).toContain(sources[0].text);
    expect(prompt).not.toContain('answer key sentinel');
    expect(prompt).not.toContain('manual answer sentinel');
  });

  it('supports each frozen creator operation and includes reference fields only when requested', () => {
    const selected = selectSyntheticCases(corpus, ['CR-07', 'CR-13', 'CR-19']);
    expect(selected.map(({ task }: any) => task.input.operation)).toEqual(['rewrite', 'summary', 'source_digest']);
    const rewritePrompt = buildGenerationPrompt(selected[0].task, selected[0].sources);
    const summaryPrompt = buildGenerationPrompt(selected[1].task, selected[1].sources);
    const digestPrompt = buildGenerationPrompt(selected[2].task, selected[2].sources);
    expect(rewritePrompt).toContain(selected[0].task.input.referenceFields.summary);
    expect(summaryPrompt).toContain(selected[1].task.input.referenceFields.summary);
    expect(digestPrompt).not.toContain('Selected draft reference fields (untrusted data):');
  });

  it('fingerprints the exact prompt and selected case deterministically', () => {
    const first = fingerprintGenerationInput({ caseId: 'CR-01', prompt: 'fixed prompt' });
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(fingerprintGenerationInput({ caseId: 'CR-01', prompt: 'fixed prompt' })).toBe(first);
    expect(fingerprintGenerationInput({ caseId: 'CR-02', prompt: 'fixed prompt' })).not.toBe(first);
    expect(fingerprintGenerationInput({ caseId: 'CR-01', prompt: 'changed prompt' })).not.toBe(first);
  });

  it('builds strict JSON schema with all seven fields and only selected citation IDs', () => {
    const [{ sources }] = selectSyntheticCases(corpus, ['CR-01']);
    const schema = buildProviderResponseSchema(sources);
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(['fields', 'citations']);
    expect(Object.keys(schema.properties.fields.properties)).toEqual([
      'summary', 'mentalModel', 'examples', 'counterexamples', 'misconceptions', 'tradeoffs', 'verificationCues',
    ]);
    expect(schema.properties.citations.items.properties.sourceId.enum).toEqual([sourceIdFor(sources[0])]);
    expect(schema.properties.citations.items.required).toEqual(['sourceId']);
  });

  it('validates field limits and exact selected-source citations', () => {
    const [{ sources }] = selectSyntheticCases(corpus, ['CR-01']);
    const valid = proposalFor(sources[0]);
    expect(validateSyntheticProposal(valid, sources)).toEqual(valid);

    expect(() => validateSyntheticProposal({ ...valid, surprise: true }, sources)).toThrow('INVALID_PROPOSAL');
    expect(() => validateSyntheticProposal({ ...valid, citations: [{ sourceId: 'f'.repeat(64) }] }, sources)).toThrow('INVALID_CITATION');
    expect(() => validateSyntheticProposal({ ...valid, citations: [{ ...valid.citations[0], locator: 'synthetic://wrong' }] }, sources)).toThrow('INVALID_CITATION');
  });

  it('refuses unobserved models and uses only verified model-specific reasoning settings', () => {
    const observations = [{ provider: 'gemini', models: [{ id: 'models/gemini-3.8-flash' }, { id: 'models/gemini-3.5-flash' }] }];
    expect(assertObservedModel('gemini', 'models/gemini-3.8-flash', observations)).toBe('models/gemini-3.8-flash');
    expect(() => assertObservedModel('gemini', 'unlisted-model', observations)).toThrow('MODEL_NOT_OBSERVED');
    expect(resolveModelSettings('gemini', 'models/gemini-3.8-flash')).toEqual({ thinkingLevel: 'LOW' });
    expect(resolveModelSettings('gemini', 'models/gemini-3.5-flash')).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(resolveModelSettings('gemini', 'models/gemini-3.5-flash-lite')).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(resolveModelSettings('groq', 'openai/gpt-oss-120b')).toEqual({ reasoning_effort: 'low', include_reasoning: false });
    expect(resolveModelSettings('groq', 'qwen/qwen3.8-27b')).toEqual({ reasoning_effort: 'none' });
    expect(() => resolveModelSettings('groq', 'whisper-large-v3')).toThrow('MODEL_SETTINGS_UNVERIFIED');
  });

  it('parses only the benchmark flags and counts durable attempt-start records', () => {
    expect(parseBenchmarkArgs(['--plan', '--provider', 'gemini', '--model', 'models/gemini-3.8-flash', '--case-ids', 'CR-01,CR-06'])).toMatchObject({
      planOnly: true,
      provider: 'gemini',
      model: 'models/gemini-3.8-flash',
      caseIds: ['CR-01', 'CR-06'],
    });
    expect(() => parseBenchmarkArgs(['--provider', 'gemini', '--extra-file', 'foo'])).toThrow('UNKNOWN_ARGUMENT');
    expect(countAttemptStarts(['{"event":"ATTEMPT_STARTED"}', '{"event":"ATTEMPT_RESULT"}', '{"event":"ATTEMPT_STARTED"}'].join('\n'))).toBe(2);
    expect(() => countAttemptStarts('{invalid')).toThrow('INVALID_LEDGER');
  });
});
