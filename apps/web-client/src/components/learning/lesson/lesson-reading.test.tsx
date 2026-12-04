import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LessonReading } from './lesson-reading';

describe('LessonReading', () => {
  it('formats article emphasis and numbered instructions without exposing raw Markdown', () => {
    const html = renderToStaticMarkup(<LessonReading content={'# Thiết kế test case\n\n## Cấu trúc\n\n- **Test Case ID:** Mã định danh\n- *Preconditions:* Điều kiện\n\n1. Nhập dữ liệu\n2. Kiểm tra kết quả'} />);
    expect(html).toContain('<strong>Test Case ID:</strong>');
    expect(html).toContain('<em>Preconditions:</em>');
    expect(html).toContain('<ol');
    expect(html).not.toContain('**Test Case ID:**');
  });

  it('keeps code literal and escapes HTML while rejecting unsafe Markdown links', () => {
    const html = renderToStaticMarkup(<LessonReading content={'`**literal**` và [tài liệu](https://example.com/docs)\n\n<script>alert(1)</script> [x](javascript:alert)'} />);
    expect(html).toContain('>**literal**</code>');
    expect(html).toContain('href="https://example.com/docs"');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('href="javascript:');
  });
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

    expect(html).toContain('<h2');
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
