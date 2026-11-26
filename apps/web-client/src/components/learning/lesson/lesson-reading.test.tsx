import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LessonReading } from './lesson-reading';

describe('LessonReading', () => {
  it('renders headings, lists, inline code, links and fenced code blocks cleanly', () => {
    const html = renderToStaticMarkup(
      <LessonReading
        content={[
          '## Giới thiệu',
          '',
          '- Sử dụng `const` mặc định',
          '- Tham khảo https://developer.mozilla.org',
          '',
          '```js',
          'const total = [1, 2].reduce((a, b) => a + b, 0);',
          '',
          'console.log(total);',
          '```',
        ].join('\n')}
      />,
    );

    expect(html).toContain('<h3');
    expect(html).toContain('Giới thiệu');
    expect(html).toContain('<code');
    expect(html).toContain('https://developer.mozilla.org');
    expect(html).toContain('<pre');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('data-language="js"');
    expect(html).toContain('console.log(total);');
    expect(html).not.toContain('```js');
  });
});
