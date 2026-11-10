import { afterEach, describe, expect, it, vi } from 'vitest';
import { rejectedOutputDiagnostic } from '../../src/modules/creator-assistance/draft-assistance/rejected-output-diagnostics.js';

afterEach(() => vi.unstubAllEnvs());
const input = { dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED', output: '{"text":"public source claim"}', stage: 'LEXICAL_SUPPORT', reason: 'LOW_CONTENT_TERM_OVERLAP' };
describe('development rejected output boundary', () => {
  it('requires explicit development opt-in and approved public/synthetic class', () => {
    vi.stubEnv('NODE_ENV', 'production'); vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    expect(rejectedOutputDiagnostic(input)).toBeUndefined();
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'false');
    expect(rejectedOutputDiagnostic(input)).toBeUndefined();
    vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    expect(rejectedOutputDiagnostic({ ...input, dataClass: 'PRIVATE' })).toBeUndefined();
    expect(rejectedOutputDiagnostic(input)?.output).toBe(input.output);
  });
  it('redacts effective credentials and common credential patterns before bounded retention', () => {
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('M5_REJECTED_OUTPUT_DIAGNOSTICS_ENABLED', 'true');
    vi.stubEnv('GROQ_API_KEY', 'development-test-secret-value');
    const result = rejectedOutputDiagnostic({ ...input, output: 'development-test-secret-value Bearer token.sample https://example.org?api_key=hidden ' + 'x'.repeat(20_000) });
    expect(result?.output).not.toContain('development-test-secret-value');
    expect(result?.output).not.toContain('token.sample');
    expect(result?.output).not.toContain('api_key=hidden');
    expect(result?.output.length).toBeLessThanOrEqual(16_000);
    expect(result?.truncated).toBe(true);
  });
});
