import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Checkbox } from './checkbox';

describe('Checkbox indeterminate state', () => {
  it('exposes mixed state while preserving the native checkbox control', () => {
    const html = renderToStaticMarkup(<Checkbox aria-label="Select visible skills" checked={false} indeterminate />);

    expect(html).toContain('type="checkbox"');
    expect(html).toContain('aria-checked="mixed"');
    expect(html).toContain('data-state="indeterminate"');
  });

  it('keeps the existing checked state for boolean consumers', () => {
    const html = renderToStaticMarkup(<Checkbox aria-label="Accept terms" checked />);

    expect(html).toContain('aria-label="Accept terms"');
    expect(html).not.toContain('aria-checked="mixed"');
    expect(html).not.toContain('data-state="indeterminate"');
  });
});
