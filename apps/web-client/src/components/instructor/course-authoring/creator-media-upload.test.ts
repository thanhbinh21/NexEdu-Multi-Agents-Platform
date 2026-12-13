import { afterEach, expect, it, vi } from 'vitest';
import { creatorFileMimeType, documentTypes, uploadFile, videoTypes } from './creator-media-upload';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['lesson.MP4', 'video/mp4'],
  ['lesson.mov', 'video/quicktime'],
  ['lesson.webm', 'video/webm'],
  ['lesson.avi', 'video/x-msvideo'],
  ['notes.pdf', 'application/pdf'],
  ['notes.doc', 'application/msword'],
  ['notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
])('sends the declared type when the browser omits it for %s', async (name, type) => {
  const file = new File(['data'], name);
  const setRequestHeader = vi.fn();
  vi.stubGlobal('XMLHttpRequest', class {
    upload = {};
    open = vi.fn();
    setRequestHeader = setRequestHeader;
    status = 200;
    onload = () => {};
    send() { this.onload(); }
  });
  const mime = creatorFileMimeType(file, type.startsWith('video/') ? videoTypes : documentTypes);
  expect(mime).toBe(type);
  expect(await uploadFile('/upload', file, mime)).toBe(true);
  expect(setRequestHeader).toHaveBeenCalledWith('Content-Type', type);
});

it('does not override a conflicting browser type or guess unsupported extensions', () => {
  expect(creatorFileMimeType(new File(['text'], 'bad.pdf', { type: 'text/plain' }), documentTypes)).toBe('');
  expect(creatorFileMimeType(new File(['text'], 'bad.exe'), documentTypes)).toBe('');
  expect(creatorFileMimeType(new File(['video'], 'bad.mp4', { type: 'video/webm' }), videoTypes)).toBe('');
  expect(creatorFileMimeType(new File(['document'], 'bad.pdf', { type: 'application/msword' }), documentTypes)).toBe('');
  expect(creatorFileMimeType(new File(['pdf'], 'notes.pdf'), videoTypes)).toBe('');
});

it('keeps provider form fields and lets the browser generate the multipart boundary', async () => {
  const file = new File(['data'], 'cover.jpg', { type: 'image/jpeg' });
  const open = vi.fn();
  const setRequestHeader = vi.fn();
  const send = vi.fn();
  vi.stubGlobal('XMLHttpRequest', class {
    upload = {};
    open = open;
    setRequestHeader = setRequestHeader;
    onabort = () => {};
    send(body: FormData) { send(body); this.onabort(); }
  });
  expect(await uploadFile('/upload', file, file.type, { folder: 'covers' })).toBe(false);
  expect(open).toHaveBeenCalledWith('POST', '/upload');
  expect(setRequestHeader).not.toHaveBeenCalled();
  const body = send.mock.calls[0][0] as FormData;
  expect(body.get('folder')).toBe('covers');
  expect(body.get('file')).toBe(file);
});
