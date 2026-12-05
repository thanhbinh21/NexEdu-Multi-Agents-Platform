'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { LessonReading } from '@/components/learning/lesson/lesson-reading';

interface CreatorPracticeTextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  description?: string;
  maxLength: number;
  rows?: number;
}

export function CreatorPracticeTextField({
  label,
  value,
  onChange,
  placeholder,
  description,
  maxLength,
  rows = 4,
}: CreatorPracticeTextFieldProps) {
  const fieldId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resizeTextarea = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = '0px';
    const borderHeight = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + borderHeight}px`;
  }, []);

  useLayoutEffect(() => {
    resizeTextarea();
  }, [resizeTextarea, value]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    let previousWidth = container.getBoundingClientRect().width;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.contentRect.width === previousWidth) return;
      previousWidth = entry.contentRect.width;
      resizeTextarea();
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [resizeTextarea]);

  const descriptionId = `${fieldId}-description`;
  const markdownHelp = 'Hỗ trợ Markdown: tiêu đề, đậm/nghiêng, danh sách, liên kết và khối mã.';

  return (
    <div ref={containerRef} className="min-w-0 space-y-1.5">
      <label htmlFor={fieldId} className="text-sm font-semibold text-foreground">{label}</label>
      <textarea
        ref={textareaRef}
        id={fieldId}
        rows={rows}
        maxLength={maxLength}
        aria-describedby={descriptionId}
        className="block min-h-20 w-full min-w-0 resize-none overflow-hidden rounded-xl border border-input bg-background/80 p-3 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {value.trim() && (
        <div role="region" aria-label={`${label} — Markdown đã định dạng`} className="min-h-20 min-w-0 break-words rounded-xl border border-input bg-background/80 p-3 text-sm [overflow-wrap:anywhere]">
          <LessonReading content={value} />
        </div>
      )}
      <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">
        {description ? `${description} ` : ''}{markdownHelp}
      </p>
    </div>
  );
}
