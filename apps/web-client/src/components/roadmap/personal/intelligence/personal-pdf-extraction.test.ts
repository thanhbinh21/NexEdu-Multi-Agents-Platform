import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractPdfText } from './personal-roadmap-intelligence';

const { getDocument } = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock('pdfjs-dist', () => ({ getDocument, GlobalWorkerOptions: {} }));

const file = () => new File(['%PDF-1.4 synthetic development content'], 'synthetic.pdf', { type: 'application/pdf' });

afterEach(() => vi.resetAllMocks());

describe('local PDF recovery', () => {
  it('preserves PDF line boundaries between requirement sections including empty line markers', async () => {
    const items = [{ str: 'Required:', hasEOL: true }, { str: 'SQL' }, { str: '', hasEOL: true }, { str: 'Preferred:' }, { str: 'Redis' }];
    const getPage = async () => ({ getTextContent: async () => ({ items }) });
    getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 1, getPage }), destroy: vi.fn(async () => undefined) });
    await expect(extractPdfText(file(), new AbortController().signal)).resolves.toBe('Required:\nSQL\nPreferred: Redis');
  });
  it('explains password protection and releases the PDF task', async () => {
    const destroy = vi.fn(async () => undefined);
    getDocument.mockReturnValue({ promise: Promise.reject(new Error('PasswordException: No password given')), destroy });

    await expect(extractPdfText(file(), new AbortController().signal)).rejects.toThrow('PDF được bảo vệ bằng mật khẩu');
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('returns recovery instructions instead of exposing PDF worker errors', async () => {
    const destroy = vi.fn(async () => undefined);
    getDocument.mockReturnValue({ promise: Promise.reject(new Error('Worker /internal/private.pdf failed')), destroy });

    await expect(extractPdfText(file(), new AbortController().signal)).rejects.toThrow('Không đọc được PDF. Hãy thử tệp khác hoặc dán nội dung.');
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('aborts an active PDF worker without returning partial text', async () => {
    let rejectTask!: (error: Error) => void;
    const task = new Promise<never>((_resolve, reject) => { rejectTask = reject; });
    const destroy = vi.fn(async () => { rejectTask(new Error('Worker destroyed')); });
    getDocument.mockReturnValue({ promise: task, destroy });
    const controller = new AbortController();
    const reading = extractPdfText(file(), controller.signal);
    const result = expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(getDocument).toHaveBeenCalledOnce());
    controller.abort();

    await result;
    expect(destroy).toHaveBeenCalled();
  });
});
