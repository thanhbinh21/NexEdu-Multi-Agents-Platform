import type { ReactNode } from 'react';

function inlineText(text: string): ReactNode[] {
  return text.split(/(https?:\/\/[^\s<>]+|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em] text-foreground">{part.slice(1, -1)}</code>;
    if (/^https?:\/\//.test(part)) {
      const url = part.replace(/[.,;]$/, '');
      try {
        const parsed = new URL(url);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return <a key={index} href={url} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-primary underline underline-offset-4 hover:opacity-90">{part}</a>;
      } catch { /* Render invalid URLs as text. */ }
    }
    return part;
  });
}

/** Renders plain text, headings, lists, fenced/inline code blocks and safe http(s) links. */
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
            if (/^#{1,3} /.test(lines[0])) {
              return (
                <section key={`${segIndex}-${index}`} className="space-y-2">
                  <h3 className="text-lg font-semibold text-foreground">{inlineText(lines[0].replace(/^#{1,3} /, ''))}</h3>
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
            return <p key={`${segIndex}-${index}`} className="whitespace-pre-wrap break-words">{inlineText(block)}</p>;
          });
      })}
    </div>
  );
}
