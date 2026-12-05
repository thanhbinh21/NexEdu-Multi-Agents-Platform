import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoadmapRichText } from './roadmap-rich-text';

describe('roadmap rich text', () => {
  it('renders fenced code, tables, and lists as safe readable content', () => {
    const html = renderToStaticMarkup(<RoadmapRichText text={[
      '## Kết quả',
      '- Dùng `fetch()`',
      '',
      '| Trạng thái | Ý nghĩa |',
      '| --- | --- |',
      '| 200 | Thành công |',
      '',
      '```js extra',
      '```ts',
      'const ok = true;',
      '```',
      '<script>alert(1)</script>',
    ].join('\n')} />);

    expect(html).toContain('<h4');
    expect(html).toContain('<ul');
    expect(html).toContain('<table');
    expect(html).toContain('<pre');
    expect(html).toContain('const ok = true;');
    expect(html).toContain('```js extra');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });
});
