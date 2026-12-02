import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ResearchRequestMessage } from './research-request-message';
import { ResearchHistoryItem } from '../roadmap/personal/operator/research/research-history-list';

describe('Research request continuity and session state', () => {
  it('renders the entire admitted request and optional source/context without technical enums', () => {
    const html = renderToStaticMarkup(<ResearchRequestMessage goal={'Yêu cầu dài\nKhông cắt nội dung'} language="en"
      inputSnapshot={{ seeds: ['https://sqlite.org/atomiccommit.html'], additionalContext: 'Nhóm hai người',
        constraints: { teamSize: '2', customFields: [{ label: 'Triển khai', value: 'VPS' }] }, versionConstraint: 'SQLite 3' }} />);
    for (const text of ['Yêu cầu dài', 'Không cắt nội dung', 'Nhóm hai người', 'https://sqlite.org/atomiccommit.html', 'VPS', 'SQLite 3', 'Tiếng Anh']) expect(html).toContain(text);
    expect(html).not.toContain('line-clamp');
    expect(html).not.toContain('APP_BLUEPRINT');
  });

  it('marks running independently of selection and labels partial results accurately', () => {
    const base = { id: 'one', goal: 'So sánh công nghệ', updatedAt: '2026-11-30T00:00:00Z', status: 'COLLECTING' as const };
    const running = renderToStaticMarkup(<ResearchHistoryItem task={base} selected={false} onSelect={vi.fn()} />);
    expect(running).toContain('research-session-running');
    expect(running).not.toContain('aria-current');
    const finished = renderToStaticMarkup(<ResearchHistoryItem task={{ ...base, status: 'PARTIAL' }} selected onSelect={vi.fn()} />);
    expect(finished).toContain('aria-current="true"');
    expect(finished).toContain('Kết quả một phần');
    expect(finished).not.toContain('Hoàn thành</span>');
    expect(finished).not.toContain('research-session-running');
  });

  it('labels completed tasks with insufficient evidence without claiming success', () => {
    const base = { id: 'one', goal: 'So sánh công nghệ', updatedAt: '2026-11-30T00:00:00Z', status: 'COMPLETED' as const };
    const task = {
      ...base,
      result: { status: 'INSUFFICIENT_EVIDENCE' } as NonNullable<Parameters<typeof ResearchHistoryItem>[0]['task']['result']>,
    };
    const html = renderToStaticMarkup(<ResearchHistoryItem task={task} selected={false} onSelect={vi.fn()} />);
    expect(html).toContain('Chưa đủ tài liệu');
    expect(html).not.toContain('Hoàn thành</span>');
  });
});
