import { createElement, type ReactNode } from 'react';

function inlineText(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\[[^\]\n]+\]\([^\s)]+\)|\*\*[^*\n]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>]+)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em] text-foreground">{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{inlineText(part.slice(2, -2))}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{inlineText(part.slice(1, -1))}</em>;
    const markdownLink = part.match(/^\[([^\]]+)\]\(([^\s)]+)\)$/);
    if (markdownLink || /^https?:\/\//.test(part)) {
      const url = markdownLink ? markdownLink[2] : part.replace(/[.,;]$/, '');
      const label = markdownLink ? markdownLink[1] : part;
      try {
        const allowed = /^https?:\/\//.test(url) || (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\'));
        const parsed = new URL(url, 'https://nexedu.invalid');
        if (allowed && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) return <a key={index} href={url} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline underline-offset-4 hover:opacity-90">{label}</a>;
      } catch { /* Render invalid URLs as text. */ }
    }
    return part;
  });
}

/** Renders article Markdown as React elements; raw HTML stays escaped. */
export function LessonReading({ content }: { content: string }) {
  const segments = content.split(/(```[^\n]*\r?\n[\s\S]*?\r?\n```)/g).filter(Boolean);

  return (
    <div className="space-y-5 text-base leading-7 text-foreground/90">
      {segments.map((segment, segIndex) => {
        const fenceMatch = segment.match(/^```([^\n]*)\r?\n([\s\S]*?)\r?\n```$/);
        if (fenceMatch) {
          const [, language, code] = fenceMatch;
          return (
            <pre
              key={`code-${segIndex}`}
              tabIndex={0}
              aria-label={language.trim() ? `Khối mã ${language.trim()}` : 'Khối mã'}
              data-language={language.trim() || undefined}
              className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <code>{code}</code>
            </pre>
          );
        }

        return segment
          .split(/\r?\n\s*\r?\n/)
          .map((block) => block.trim())
          .filter(Boolean)
          .map((block, index) => {
            const lines = block.split(/\r?\n/);
            const heading = lines[0].match(/^(#{1,6})\s+(.+)$/);
            if (heading) {
              const level = heading[1].length;
              const size = level === 1 ? 'text-2xl' : level === 2 ? 'text-xl' : 'text-lg';
              return (
                <section key={`${segIndex}-${index}`} className="space-y-2">
                  {createElement(`h${level}`, { className: `${size} font-semibold leading-snug text-foreground` }, inlineText(heading[2]))}
                  {lines.length > 1 && <LessonReading content={lines.slice(1).join('\n')} />}
                </section>
              );
            }
            if (lines.every((line) => /^[-*] /.test(line))) {
              return (
                <ul key={`${segIndex}-${index}`} className="list-disc space-y-2 pl-6">
                  {lines.map((line, lineIndex) => <li key={lineIndex}>{inlineText(line.slice(2))}</li>)}
                </ul>
              );
            }
            if (lines.every((line) => /^\d+\.\s+/.test(line))) {
              return <ol key={`${segIndex}-${index}`} start={Number.parseInt(lines[0], 10)} className="list-decimal space-y-2 pl-6">
                {lines.map((line, lineIndex) => <li key={lineIndex}>{inlineText(line.replace(/^\d+\.\s+/, ''))}</li>)}
              </ol>;
            }
            return <p key={`${segIndex}-${index}`} className="whitespace-pre-wrap break-words">{inlineText(block)}</p>;
          });
      })}
    </div>
  );
}
