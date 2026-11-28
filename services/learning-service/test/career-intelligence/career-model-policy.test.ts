import { describe, expect, it } from 'vitest';
import { isCareerModelAllowed } from '../../src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.js';

describe('Career capability model policy', () => {
  it('accepts only the primary model or the declared qualified backup', () => {
    const config = { model: 'hydrogen-primary', backupModel: 'openai/gpt-oss-120b' };
    expect(isCareerModelAllowed(config, 'hydrogen-primary')).toBe(true);
    expect(isCareerModelAllowed(config, 'openai/gpt-oss-120b')).toBe(true);
    expect(isCareerModelAllowed(config, 'unlisted-model')).toBe(false);
    expect(isCareerModelAllowed({ model: 'hydrogen-primary' }, 'openai/gpt-oss-120b')).toBe(false);
  });
});
