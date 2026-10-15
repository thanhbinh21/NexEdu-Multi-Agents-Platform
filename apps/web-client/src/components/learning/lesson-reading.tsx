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

/** Small safe reading format: plain text, headings, lists, code and source links. */
export function LessonReading({ content }: { content: string }) {
  return <div className="space-y-5 text-base leading-7 text-foreground/90">
    {content.split(/\n\s*\n/).map((block, index) => {
      const lines = block.split('\n');
      if (/^#{1,3} /.test(lines[0])) return <section key={index} className="space-y-2"><h3 className="text-lg font-semibold text-foreground">{inlineText(lines[0].replace(/^#{1,3} /, ''))}</h3>{lines.length > 1 && <LessonReading content={lines.slice(1).join('\n')} />}</section>;
      if (lines.every(line => /^[-*] /.test(line))) return <ul key={index} className="list-disc space-y-2 pl-6">{lines.map((line, lineIndex) => <li key={lineIndex}>{inlineText(line.slice(2))}</li>)}</ul>;
      return <p key={index} className="whitespace-pre-wrap break-words">{inlineText(block)}</p>;
    })}
  </div>;
}
