import { describe, expect, it } from 'vitest';
import { operatorUsageCost } from '../../src/learning-operator/operator-budget.service.js';

describe('operator integer monetary accounting', () => {
  it('rounds each token price up in micro dollars without floating point', () => {
    expect(operatorUsageCost(1, 1, 1n, 1n)).toBe(2n);
    expect(operatorUsageCost(12000, 2000, 150000n, 600000n)).toBe(3000n);
  });
  it('rejects negative, fractional or unsafe token counts', () => {
    for (const tokens of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) expect(() => operatorUsageCost(tokens, 0, 1n, 1n)).toThrow();
    expect(() => operatorUsageCost(0, 0, -1n, 1n)).toThrow();
    expect(operatorUsageCost(131072, 2000, 0n, 0n)).toBe(0n);
  });
});
