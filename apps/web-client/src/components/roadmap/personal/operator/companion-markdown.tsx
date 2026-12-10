'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

const PROSE_UUID_CITATION_PATTERN = / ?(?:\[([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\s*,\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*)\]|\((?:ref|source|nguồn)\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\s*,\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*)\))(?!\()/giu;

function dedupeContiguousCitationGroups(text: string): string {
	return text.replace(/((?:\[\d+\](?:\((?:https?:\/\/|\/)[^\s)]*\))?)(?:\s*\[\d+\](?:\((?:https?:\/\/|\/)[^\s)]*\))?)+)/giu, (group) => {
    const badges = group.match(/\[\d+\](?:\((?:https?:\/\/|\/)[^\s)]*\))?/giu) ?? [];
    const seen = new Set<string>();
    return badges.filter((badge) => {
      const number = /^\[(\d+)\]/u.exec(badge)?.[1];
      if (!number || seen.has(number)) return false;
      seen.add(number);
      return true;
    }).join(' ');
  });
}

function formatProseCitations(
  prose: string,
  options?: {
    citationRefs?: readonly string[];
    supportingSources?: ReadonlyArray<{ citationRefs: readonly string[] }>;
    displaySources?: ReadonlyArray<{ refId: string; aliasRefIds?: readonly string[]; href?: string }>;
  },
): string {
  const formatted = prose.replace(PROSE_UUID_CITATION_PATTERN, (_full, bracketInner: string | undefined, parenInner: string | undefined) => {
    const inner = bracketInner ?? parenInner ?? '';
    const uuids = inner.split(',').map((id) => id.trim()).filter(Boolean);
    const badges: string[] = [];
    for (const uuid of uuids) {
      if (options?.displaySources?.length) {
        const displayIdx = options.displaySources.findIndex((source) =>
          source.refId === uuid || source.aliasRefIds?.includes(uuid));
        if (displayIdx >= 0) {
          const badge = `[${displayIdx + 1}]`;
          const href = options.displaySources[displayIdx]?.href;
          const safeHref = href && (/^https?:\/\//iu.test(href) || (/^\/(?!\/)/u.test(href)))
            ? href.replace(/\)/gu, '%29')
            : undefined;
          const displayBadge = safeHref ? `${badge}(${safeHref})` : badge;
          if (!badges.includes(displayBadge)) badges.push(displayBadge);
        }
        continue;
      }
      if (options?.citationRefs?.includes(uuid)) continue;
      const sourceIndex = options?.supportingSources?.findIndex((source) => source.citationRefs.includes(uuid)) ?? -1;
      if (sourceIndex >= 0) {
        const badge = `[${sourceIndex + 1}]`;
        if (!badges.includes(badge)) badges.push(badge);
      }
    }
    return badges.length > 0 ? ` ${badges.join(' ')}` : '';
  });
  return dedupeContiguousCitationGroups(formatted)
    .replace(/ ?\((?:source|ref|nguồn)\s+[0-9a-f]{6,12}(?:\s*,\s*[0-9a-f]{6,12})*\)/giu, '')
    .replace(/ ?\[(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{3,12}(?:\s*,\s*(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{3,12})*\](?!\()/giu, ' (trích dẫn chưa xác minh)')
    .replace(/(?:\s*\(trích dẫn chưa xác minh\)){2,}/gu, ' (trích dẫn chưa xác minh)')
    .replace(/ +([.,;:!?])/gu, '$1')
    .replace(/ {2,}/gu, ' ');
}

const BACKTICK_UUID_CITATION_PATTERN = /`(\[\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\s*,\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})*\s*\])`/giu;
const BACKTICK_PAREN_CITATION_PATTERN = /\((ref|source|nguồn)\s+(`?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`?(?:\s*,\s*`?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`?)*)\)/giu;

export function formatCompanionDisplayText(
  text: string,
  options?: {
    citationRefs?: readonly string[];
    supportingSources?: ReadonlyArray<{ citationRefs: readonly string[] }>;
    displaySources?: ReadonlyArray<{ refId: string; aliasRefIds?: readonly string[]; href?: string }>;
  },
): string {
  return text.split(/(```[\s\S]*?```)/g).map((chunk) => {
    if (chunk.startsWith('```') && chunk.endsWith('```') && chunk.length >= 6) return chunk;
    const normalizedChunk = chunk.replace(BACKTICK_UUID_CITATION_PATTERN, '$1')
      .replace(BACKTICK_PAREN_CITATION_PATTERN, (_match, label: string, ids: string) => `(${label} ${ids.replace(/`/gu, '')})`);
    return normalizedChunk.split(/(`[^`]+`)/g).map((part) => (
      part.startsWith('`') && part.endsWith('`') ? part : formatProseCitations(part, options)
    )).join('');
  }).join('');
}

// Parse inline markdown: code, bold, italic, links
export function formatInlineText(text: string): React.ReactNode {
  // Pattern to match inline code, bold-italic, bold, italic, links
  const tokens: React.ReactNode[] = [];
  let remaining = text;
  let keyIndex = 0;

  while (remaining.length > 0) {
    // 1. Inline code: `code`
    const codeMatch = remaining.match(/^(.*?)`([^`]+)`([\s\S]*)$/);
    // 2. Bold-italic: ***text***
    const boldItalicMatch = remaining.match(/^(.*?)\*\*\*([^*]+)\*\*\*([\s\S]*)$/);
    // 3. Bold: **text**
    const boldMatch = remaining.match(/^(.*?)\*\*([^*]+)\*\*([\s\S]*)$/);
    // Emphasis must touch non-whitespace text and cannot consume an inline code span.
    const italicMatch = remaining.match(/^(.*?)\*([^\s*`](?:[^*`]*[^\s*`])?)\*([\s\S]*)$/);
    // 5. Safe Link: [label](url) — http/https or root-relative only
    const linkMatch = remaining.match(/^(.*?)\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)([\s\S]*)$/);

    // Find the earliest match
    const candidates: Array<{ type: 'code' | 'boldItalic' | 'bold' | 'italic' | 'link'; match: RegExpMatchArray; index: number }> = [];
    if (codeMatch && codeMatch[1] !== undefined) candidates.push({ type: 'code', match: codeMatch, index: codeMatch[1].length });
    if (boldItalicMatch && boldItalicMatch[1] !== undefined) candidates.push({ type: 'boldItalic', match: boldItalicMatch, index: boldItalicMatch[1].length });
    if (boldMatch && boldMatch[1] !== undefined) candidates.push({ type: 'bold', match: boldMatch, index: boldMatch[1].length });
    if (italicMatch && italicMatch[1] !== undefined) candidates.push({ type: 'italic', match: italicMatch, index: italicMatch[1].length });
    if (linkMatch && linkMatch[1] !== undefined) candidates.push({ type: 'link', match: linkMatch, index: linkMatch[1].length });

    if (candidates.length === 0) {
      tokens.push(remaining);
      break;
    }

    candidates.sort((a, b) => a.index - b.index);
    const earliest = candidates[0]!;
    const prefix = earliest.match[1]!;
    const content = earliest.match[2]!;
    const suffix = earliest.match[earliest.type === 'link' ? 4 : 3]!;

    if (prefix) tokens.push(prefix);

    const key = `inline-${keyIndex++}`;
    if (earliest.type === 'code') {
      tokens.push(
        <code key={key} className="break-words rounded-md bg-secondary/80 px-1.5 py-0.5 font-mono text-xs text-secondary-foreground font-medium border border-border/40">
          {content}
        </code>
      );
    } else if (earliest.type === 'boldItalic') {
      tokens.push(<strong key={key} className="font-semibold italic text-foreground">{content}</strong>);
    } else if (earliest.type === 'bold') {
      tokens.push(<strong key={key} className="font-semibold text-foreground">{content}</strong>);
    } else if (earliest.type === 'italic') {
      tokens.push(<em key={key} className="italic text-foreground/90">{content}</em>);
    } else if (earliest.type === 'link') {
      const href = earliest.match[3]!;
      const isExternal = href.startsWith('http');
      tokens.push(
        <a
          key={key}
          href={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="font-medium text-primary underline underline-offset-2 hover:text-primary/80 transition-colors"
        >
          {content}
        </a>
      );
    }

    remaining = suffix;
  }

  return tokens.length === 1 && typeof tokens[0] === 'string' ? tokens[0] : <>{tokens}</>;
}

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write failed or unpermitted; do not falsely report success
    }
  };

  return (
    <div className="relative my-3.5 rounded-xl border border-border/70 bg-secondary/60 text-xs overflow-hidden shadow-2xs">
      <div className="flex items-center justify-between border-b border-border/50 bg-secondary/90 px-3.5 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono font-medium uppercase tracking-wider">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:bg-background/60 hover:text-foreground transition-colors"
          title="Sao chép mã"
          aria-label="Sao chép đoạn mã"
        >
          {copied ? <Check className="size-3 text-green-500" /> : <Copy className="size-3" />}
          <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto font-mono text-xs leading-relaxed text-secondary-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownTable({ rows }: { rows: string[] }) {
  // Filter out delimiter rows e.g. | --- | --- |
  const isDelimiter = (line: string) => /^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(line.trim());

  const parseRow = (line: string) => {
    const trimmed = line.trim();
    const withoutEdges = trimmed.replace(/^\|/, '').replace(/\|$/, '');
    return withoutEdges.split('|').map(cell => cell.trim());
  };

  const cleanRows = rows.map(r => r.trim()).filter(Boolean);
  if (cleanRows.length === 0) return null;

  const headerRow = cleanRows[0];
  const dataRows = cleanRows.slice(1).filter(r => !isDelimiter(r));
  const headers = headerRow ? parseRow(headerRow) : [];

  return (
    <div className="my-3.5 w-full overflow-x-auto rounded-xl border border-border/70 bg-card/60 shadow-2xs">
      <table className="w-full text-left text-xs border-collapse">
        {headers.length > 0 && (
          <thead className="border-b border-border/70 bg-muted/60 text-foreground font-semibold">
            <tr>
              {headers.map((header, i) => (
                <th key={i} className="px-3.5 py-2.5 font-medium border-r border-border/40 last:border-r-0">
                  {formatInlineText(header)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody className="divide-y divide-border/40">
          {dataRows.map((rowStr, rowIndex) => {
            const cells = parseRow(rowStr);
            return (
              <tr key={rowIndex} className="hover:bg-muted/30 transition-colors">
                {cells.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-3.5 py-2.5 border-r border-border/40 last:border-r-0 text-foreground/90 leading-relaxed">
                    {formatInlineText(cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function normalizeProseChunk(chunk: string): string {
  // Split by inline code so we never touch literal \n inside `code`
  const parts = chunk.split(/(`[^`]+`)/g);
  return parts.map((part) => {
    if (part.startsWith('`') && part.endsWith('`')) return part;
    // In prose outside code, unescape literal \n, \r\n to actual newlines, and unescape literal \" to "
    return part.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\"/g, '"');
  }).join('');
}

export function CompanionMarkdown({ text }: { text: string }) {
  // Normalize CRLF newlines without corrupting literal string escape sequences like \n in code
  const normalized = text.replace(/\r\n/g, '\n');

  // Split into code block chunks vs regular text chunks
  const chunks = normalized.split(/(```[\s\S]*?```)/g);

  return (
    <div className="min-w-0 space-y-2.5 break-words text-sm leading-relaxed text-foreground/90">
      {chunks.map((rawChunk, chunkIdx) => {
        if (!rawChunk) return null;

        if (rawChunk.startsWith('```') && rawChunk.endsWith('```') && rawChunk.length >= 6) {
          const inner = rawChunk.slice(3, -3);
          const firstLineBreak = inner.indexOf('\n');
          let language = '';
          let code = '';

          if (firstLineBreak >= 0) {
            language = inner.slice(0, firstLineBreak).trim();
            code = inner.slice(firstLineBreak + 1);
          } else if (inner.includes('\\n')) {
            // Handle F-FORMAT where newlines in code fence are escaped as literal \n
            const escapedLineBreak = inner.indexOf('\\n');
            language = inner.slice(0, escapedLineBreak).trim();
            code = inner.slice(escapedLineBreak + 2).replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n');
          } else {
            language = '';
            code = inner;
          }

          return <CodeBlock key={chunkIdx} code={code} language={language} />;
        }

        const chunk = normalizeProseChunk(rawChunk);

        // Parse regular markdown: headings, tables, lists, blockquotes, paragraphs
        const lines = chunk.split('\n');
        const elements: React.ReactNode[] = [];
        let i = 0;

        const isHeading = (l: string) => /^(#{1,6})\s+(.+)$/.test(l);
        const isTableLine = (l: string) => l.trim().startsWith('|') && l.includes('|');
        const isUnorderedList = (l: string) => /^(\s*)[-*+]\s+/.test(l);
        const isOrderedList = (l: string) => /^(\s*)\d+\.\s+/.test(l);
        const isBlockquote = (l: string) => /^\s*>\s?/.test(l);
        const isBlockBoundary = (l: string) => !l.trim() || isHeading(l) || isTableLine(l) || isUnorderedList(l) || isOrderedList(l) || isBlockquote(l);

        while (i < lines.length) {
          const line = lines[i]!;

          // Blank line
          if (!line.trim()) {
            i++;
            continue;
          }

          // Markdown Table detection (starts and ends with | or contains |)
          if (isTableLine(line)) {
            const tableLines: string[] = [];
            while (i < lines.length && isTableLine(lines[i]!)) {
              tableLines.push(lines[i]!);
              i++;
            }
            elements.push(<MarkdownTable key={`tbl-${chunkIdx}-${i}`} rows={tableLines} />);
            continue;
          }

          // Blockquote (> text)
          if (isBlockquote(line)) {
            const quoteLines: string[] = [];
            while (i < lines.length && isBlockquote(lines[i]!)) {
              quoteLines.push(lines[i]!.replace(/^\s*>\s?/, ''));
              i++;
            }
            elements.push(
              <blockquote key={`bq-${chunkIdx}-${i}`} className="my-2.5 border-l-3 border-primary/40 bg-primary/5 pl-3.5 py-2 text-xs text-foreground/90 rounded-r-xl">
                {quoteLines.map((ql, qIdx) => (
                  <p key={qIdx} className="leading-relaxed">{formatInlineText(ql)}</p>
                ))}
              </blockquote>
            );
            continue;
          }

          // Headings 1–6
          const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
          if (headingMatch) {
            const level = headingMatch[1]!.length;
            const content = headingMatch[2]!;
            if (level === 1) {
              elements.push(<h1 key={`h1-${chunkIdx}-${i}`} className="text-lg font-bold text-foreground mt-4 mb-2">{formatInlineText(content)}</h1>);
            } else if (level === 2) {
              elements.push(<h2 key={`h2-${chunkIdx}-${i}`} className="text-base font-bold text-foreground mt-4 mb-2">{formatInlineText(content)}</h2>);
            } else if (level === 3) {
              elements.push(<h3 key={`h3-${chunkIdx}-${i}`} className="text-sm font-semibold text-foreground mt-3.5 mb-1.5">{formatInlineText(content)}</h3>);
            } else if (level === 4) {
              elements.push(<h4 key={`h4-${chunkIdx}-${i}`} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-3 mb-1">{formatInlineText(content)}</h4>);
            } else if (level === 5) {
              elements.push(<h5 key={`h5-${chunkIdx}-${i}`} className="text-xs font-semibold text-muted-foreground mt-2.5 mb-1">{formatInlineText(content)}</h5>);
            } else {
              elements.push(<h6 key={`h6-${chunkIdx}-${i}`} className="text-xs font-medium text-muted-foreground mt-2 mb-1">{formatInlineText(content)}</h6>);
            }
            i++;
            continue;
          }

          // Unordered list (- or * )
          if (isUnorderedList(line)) {
            const listItems: string[] = [];
            while (i < lines.length && isUnorderedList(lines[i]!)) {
              listItems.push(lines[i]!.replace(/^(\s*)[-*+]\s+/, ''));
              i++;
            }
            elements.push(
              <ul key={`ul-${chunkIdx}-${i}`} className="my-2 ml-5 list-disc space-y-1 text-sm text-foreground/90">
                {listItems.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {formatInlineText(item)}
                  </li>
                ))}
              </ul>
            );
            continue;
          }

          // Ordered list (1. 2. etc)
          if (isOrderedList(line)) {
            const listItems: string[] = [];
            while (i < lines.length && isOrderedList(lines[i]!)) {
              listItems.push(lines[i]!.replace(/^(\s*)\d+\.\s+/, ''));
              i++;
            }
            elements.push(
              <ol key={`ol-${chunkIdx}-${i}`} className="my-2 ml-5 list-decimal space-y-1 text-sm text-foreground/90">
                {listItems.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {formatInlineText(item)}
                  </li>
                ))}
              </ol>
            );
            continue;
          }

          // Normal paragraph: gather consecutive non-empty lines that aren't other block elements
          const paragraphLines: string[] = [];
          while (i < lines.length && !isBlockBoundary(lines[i]!)) {
            paragraphLines.push(lines[i]!);
            i++;
          }

          if (paragraphLines.length > 0) {
            elements.push(
              <p key={`p-${chunkIdx}-${i}`} className="text-sm leading-relaxed text-foreground/90 my-1.5">
                {formatInlineText(paragraphLines.join(' '))}
              </p>
            );
            continue;
          }

          // Loop progression guarantee: consume at least one line if no other block matched
          if (i < lines.length) {
            elements.push(
              <p key={`fb-${chunkIdx}-${i}`} className="text-sm leading-relaxed text-foreground/90 my-1.5">
                {formatInlineText(lines[i]!)}
              </p>
            );
            i++;
          }
        }

        return <div key={chunkIdx} className="space-y-1.5">{elements}</div>;
      })}
    </div>
  );
}
