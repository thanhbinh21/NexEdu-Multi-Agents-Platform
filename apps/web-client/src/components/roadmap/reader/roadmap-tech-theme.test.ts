import { describe, expect, it } from 'vitest';
import { getTechTheme } from './roadmap-tech-theme';

describe('getTechTheme', () => {
  it('matches domain keywords at token boundaries', () => {
    expect(getTechTheme('backend-distributed-failures').domain).toBe('architecture');
  });

  it('gives networking terms precedence over a generic cache term', () => {
    expect(getTechTheme('dns-resolution-and-cache').domain).toBe('networking');
    expect(getTechTheme('redis-cache').domain).toBe('database');
  });
});
