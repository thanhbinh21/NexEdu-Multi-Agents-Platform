import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompanionMarkdown, formatCompanionDisplayText } from './companion-markdown';

describe('CompanionMarkdown (R03 & R08 regressions)', () => {
  it('renders headings 1 through 6 correctly without hanging', () => {
    const text = [
      '# Heading 1',
      '## Heading 2',
      '### Heading 3',
      '#### Heading 4',
      '##### Heading 5',
      '###### Heading 6',
    ].join('\n\n');

    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('<h1');
    expect(html).toContain('Heading 1</h1>');
    expect(html).toContain('<h2');
    expect(html).toContain('Heading 2</h2>');
    expect(html).toContain('<h3');
    expect(html).toContain('Heading 3</h3>');
    expect(html).toContain('<h4');
    expect(html).toContain('Heading 4</h4>');
    expect(html).toContain('<h5');
    expect(html).toContain('Heading 5</h5>');
    expect(html).toContain('<h6');
    expect(html).toContain('Heading 6</h6>');
  });

  it('safely renders non-heading lines starting with # such as #include without hanging or looping infinitely', () => {
    const text = [
      '#include <stdio.h>',
      '#include <stdlib.h>',
      'int main() { return 0; }',
    ].join('\n');

    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('#include &lt;stdio.h&gt;');
    expect(html).toContain('int main()');
  });

  it('preserves literal \\n escape sequences inside code blocks without corrupting into literal newlines', () => {
    const rawCode = String.raw`const separator = "\n";`;
    const text = ['```typescript', rawCode, '```'].join('\n');

    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('const separator = &quot;\\n&quot;;');
    expect(html).not.toContain('const separator = &quot;\n&quot;;');
  });

  it('preserves multiplication operators in prose and does not pair emphasis across inline code', () => {
    const text = 'CREATE TABLE a (b int AS (a * 2) STORED); CREATE TABLE b (b int AS (a * 2) VIRTUAL); Use `quantity * unit_price` and *verify*.';
    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('a * 2) STORED');
    expect(html).toContain('a * 2) VIRTUAL');
    expect(html).toContain('quantity * unit_price</code>');
    expect(html).toContain('>verify</em>');
  });

  it('renders inline formatting, lists and markdown tables cleanly', () => {
    const text = [
      '### Tổng quan',
      '- Mục danh sách **đậm** và *nghiêng*',
      '- Đoạn mã inline `const x = 10;`',
      '- Liên kết an toàn [NexEdu Roadmaps](/roadmaps)',
      '',
      '> Lưu ý: Đây là trích dẫn ghi chú quan trọng.',
      '',
      '| Tiêu đề 1 | Tiêu đề 2 |',
      '| --- | --- |',
      '| Giá trị A | Giá trị B |',
    ].join('\n');

    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('Tổng quan');
    expect(html).toContain('<ul');
    expect(html).toContain('<strong');
    expect(html).toContain('<code');
    expect(html).toContain('<a');
    expect(html).toContain('href="/roadmaps"');
    expect(html).toContain('NexEdu Roadmaps</a>');
    expect(html).toContain('<blockquote');
    expect(html).toContain('Lưu ý: Đây là trích dẫn ghi chú quan trọng.');
    expect(html).toContain('<table');
    expect(html).toContain('Giá trị A');
  });

  it('correctly resolves F-FORMAT literal \\n in prose outside code blocks while preserving code blocks and inline code', () => {
    const text = [
      'Chào bạn!\\nTôi là trợ lý AI.\\n\\n- Mục 1\\n- Mục 2',
      '```sql',
      'SELECT "\\n" FROM dual;',
      '```',
      'Dùng `\\n` để kiểm tra.',
    ].join('\n');

    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('Chào bạn!');
    expect(html).toContain('Tôi là trợ lý AI.');
    expect(html).toContain('<ul');
    expect(html).toContain('Mục 1');
    expect(html).toContain('Mục 2');
    expect(html).toContain('SELECT &quot;\\n&quot; FROM dual;');
    expect(html).toContain('>\\n</code>');
  });

  it('correctly extracts language and multiline code when code fence delimiter uses escaped \\n', () => {
    const rawFFormatCode = '```java\\npublic class HelloWorld {\\n    public static void main(String[] args) {\\n        System.out.println("Hello");\\n    }\\n}```';

    const html = renderToStaticMarkup(<CompanionMarkdown text={rawFFormatCode} />);
    expect(html).toContain('java</span>');
    expect(html).toContain('public class HelloWorld {');
    expect(html).toContain('\n    public static void main(String[] args) {');
    expect(html).not.toContain('java\\npublic class');
  });

  it('WP4: unescapes literal escaped quotes \\" in prose while preserving code blocks and inline code', () => {
    const text = 'Giai đoạn \\"Cơ bản Backend\\" bao gồm `String s = "\\"";` và mã nguồn.';
    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);
    expect(html).toContain('Giai đoạn &quot;Cơ bản Backend&quot; bao gồm');
    expect(html).toContain('String s = &quot;\\&quot;&quot;;');
  });

  it('WP5: formats [uuid] and (ref uuid) into numbered displaySources, dedupes contiguous badge groups, and preserves separate claims and code', () => {
    const refA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const refB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const refUnknown = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const text = `Nhận định 1 [${refA}] (ref ${refA}) [${refB}] [${refUnknown}]. Nhận định 2 [${refA}] (source 3299fe2b) (nguồn 770f351f, 4e912e64). \`code [${refA}] (source 3299fe2b)\``;
    const formatted = formatCompanionDisplayText(text, {
      displaySources: [{ refId: refA }, { refId: refB }],
    });
    expect(formatted).toBe(`Nhận định 1 [1] [2]. Nhận định 2 [1]. \`code [${refA}] (source 3299fe2b)\``);
  });

  it('renders issued citation markers as links to their resolved public source and preserves literal numbers and code', () => {
    const ref = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const text = formatCompanionDisplayText(
      `Có căn cứ [${ref}] (ref ${ref}) nhưng [8] chưa có nguồn. \`[${ref}] [1]\``,
      { displaySources: [{ refId: ref, href: '/roadmaps/backend/items/item-http' }] },
    );
    const html = renderToStaticMarkup(<CompanionMarkdown text={text} />);

    expect(html).toContain('href="/roadmaps/backend/items/item-http"');
    expect(html).toContain('>1</a>');
    expect(html.match(/href="\/roadmaps\/backend\/items\/item-http"/gu)).toHaveLength(1);
    expect(html).toContain('[8] chưa có nguồn');
    expect(html).toContain(`[${ref}] [1]</code>`);
  });

  it('resolves parenthesized citations whose exact UUIDs are individually backticked', () => {
    const refA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const refB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const formatted = formatCompanionDisplayText(
      `Claim (ref \`${refA}\`, \`${refB}\`). Keep \`const id = "${refA}"\`.`,
      { displaySources: [{ refId: refA }, { refId: refB }] },
    );
    expect(formatted).toBe(`Claim [1] [2]. Keep \`const id = "${refA}"\`.`);
  });

  it('B4: resolves grouped aliasRefIds to one display number, marks short hex markers unverified without linking, and keeps [row] and code intact', () => {
    const refA1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const refA2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
    const formatted = formatCompanionDisplayText(
      'Outbox tránh dual-write [fd0b] và đảm bảo idempotency [67a]. Chi tiết thêm [row] ở mục này.',
      {
        displaySources: [{ refId: refA1, aliasRefIds: [refA1, refA2], href: '/roadmaps/backend/items/outbox' }],
      },
    );
    expect(formatted).not.toContain('[fd0b]');
    expect(formatted).not.toContain('[67a]');
    expect(formatted).toContain('trích dẫn chưa xác minh');
    expect(formatted).toContain('[row]');

    const grouped = formatCompanionDisplayText(
      `Ý tưởng [${refA1}] và ví dụ \`[${refA2}]\`, giữ nguyên \`[fd0b]\` và \`const x = 1\`.`,
      {
        displaySources: [{ refId: refA1, aliasRefIds: [refA1, refA2], href: '/roadmaps/backend/items/outbox' }],
      },
    );
    expect(grouped).toBe('Ý tưởng [1](/roadmaps/backend/items/outbox) và ví dụ [1](/roadmaps/backend/items/outbox), giữ nguyên `[fd0b]` và `const x = 1`.');
  });
});
