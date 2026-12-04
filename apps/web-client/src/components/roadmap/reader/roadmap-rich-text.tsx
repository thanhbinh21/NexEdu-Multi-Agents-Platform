import type { ReactNode } from 'react';

function inlineText(text: string): ReactNode {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.88em] font-semibold text-primary">{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function tableCells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}

function isTable(lines: string[], index: number): boolean {
  const row = lines[index];
  const delimiter = lines[index + 1];
  return Boolean(row?.includes('|') && delimiter?.includes('|') && tableCells(delimiter).every(cell => /^:?-{3,}:?$/.test(cell)));
}

function MarkdownTable({ rows }: { rows: string[] }) {
  const [header, ...body] = rows;
  return <div className="my-3 max-w-full overflow-x-auto rounded-xl border border-border/70 bg-card/60">
    <table className="w-full border-collapse text-left text-sm">
      <thead className="border-b border-border/70 bg-muted/60"><tr>{tableCells(header ?? '').map((cell, index) => <th key={index} scope="col" className="border-r border-border/40 px-3 py-2.5 font-semibold last:border-r-0">{inlineText(cell)}</th>)}</tr></thead>
      <tbody className="divide-y divide-border/40">{body.filter(row => !tableCells(row).every(cell => /^:?-{3,}:?$/.test(cell))).map((row, rowIndex) => <tr key={rowIndex}>{tableCells(row).map((cell, cellIndex) => <td key={cellIndex} className="border-r border-border/40 px-3 py-2.5 leading-relaxed last:border-r-0">{inlineText(cell)}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

/** Renders the safe Markdown subset used by canonical learner content; raw HTML stays text. */
export function RoadmapRichText({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  const boundary = (line: string, lineIndex: number) => !line.trim() || /^```([\w.+-]*)\s*$/.test(line) || /^#{1,6}\s/.test(line) || /^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line) || isTable(lines, lineIndex);

  while (index < lines.length) {
    const line = lines[index]!;
    if (!line.trim()) { index++; continue; }

    const fence = line.match(/^```([\w.+-]*)\s*$/);
    if (fence) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !/^```\s*$/.test(lines[index]!)) code.push(lines[index++]!);
      if (index < lines.length) index++;
      blocks.push(<pre key={`code-${blocks.length}`} tabIndex={0} aria-label={fence[1] ? `Mã nguồn ${fence[1]}` : 'Mã nguồn'} className="my-3 max-w-full overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50"><code>{code.join('\n')}</code></pre>);
      continue;
    }

    if (isTable(lines, index)) {
      const rows: string[] = [];
      while (index < lines.length && lines[index]!.includes('|')) rows.push(lines[index++]!);
      blocks.push(<MarkdownTable key={`table-${blocks.length}`} rows={rows} />);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = Math.min(6, 2 + heading[1]!.length);
      const Heading = `h${level}` as 'h3' | 'h4' | 'h5' | 'h6';
      blocks.push(<Heading key={`heading-${blocks.length}`} className="my-2 font-bold text-foreground">{inlineText(heading[2]!)}</Heading>);
      index++;
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items: string[] = [];
      while (index < lines.length && (ordered ? /^\s*\d+\.\s+/ : /^\s*[-*+]\s+/).test(lines[index]!)) {
        items.push(lines[index++]!.replace(/^\s*(?:[-*+]|\d+\.)\s+/, ''));
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={`list-${blocks.length}`} className={ordered ? 'my-2 list-decimal space-y-1 pl-6' : 'my-2 list-disc space-y-1 pl-6'}>{items.map((item, itemIndex) => <li key={itemIndex} className="pl-1 leading-relaxed">{inlineText(item)}</li>)}</List>);
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && !boundary(lines[index]!, index)) paragraph.push(lines[index++]!);
    if (paragraph.length) blocks.push(<p key={`paragraph-${blocks.length}`} className="my-1.5 whitespace-pre-line leading-relaxed text-foreground/90">{inlineText(paragraph.join('\n'))}</p>);
  }

  return <div className="min-w-0 break-words text-sm sm:text-base">{blocks}</div>;
}
