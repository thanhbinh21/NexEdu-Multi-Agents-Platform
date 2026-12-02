import { describe, expect, it } from 'vitest';
import { fitPopoverToAnchor } from './popover-position';

describe('popover vertical placement', () => {
  it('keeps a tall filter below its trigger and makes its contents scroll', () => {
    const result = fitPopoverToAnchor({ top: 300, bottom: 340 }, 600, 800, 4);
    expect(result.top).toBe(344);
    expect(result.maxHeight).toBe(448);
    expect(result.top + Math.min(600, result.maxHeight)).toBeLessThanOrEqual(792);
  });

  it('opens above a trigger near the bottom without covering it', () => {
    const result = fitPopoverToAnchor({ top: 700, bottom: 740 }, 500, 800, 4);
    expect(result.top + Math.min(500, result.maxHeight)).toBeLessThanOrEqual(696);
  });
});
