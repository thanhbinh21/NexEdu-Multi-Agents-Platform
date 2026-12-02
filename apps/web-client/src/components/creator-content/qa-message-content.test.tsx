import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QaMessageContent } from './qa-message-content';

describe('Q&A formatted content', () => {
  it('renders basic formatting while escaping untrusted HTML', () => {
    const html = renderToStaticMarkup(<QaMessageContent content={'**Quan trọng** *ví dụ* `POST` <img src=x onerror=alert(1)>'} />);
    expect(html).toContain('<strong>Quan trọng</strong>');
    expect(html).toContain('<em>ví dụ</em>');
    expect(html).toContain('POST</code>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});
