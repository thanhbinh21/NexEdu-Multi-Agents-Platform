import { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { gzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup: mocks.lookup }));
vi.mock('node:https', () => ({ request: mocks.request }));
import { importPublicJdUrl, extractJdText, isPublicJdAddress } from '../../src/modules/roadmap-knowledge/career-intelligence/public-jd-import.js';

function respond(body: string | Buffer, headers: Record<string, string> = { 'content-type': 'text/html' }, statusCode = 200) {
  mocks.request.mockImplementationOnce((_url, options, callback) => {
    const request = new EventEmitter() as EventEmitter & { end: () => void; destroy: (error?: Error) => void };
    request.end = () => {
      options.lookup('jobs.example.org', {}, (error: unknown, address: unknown) => {
        expect(error).toBeNull();
        expect(address).toBe('93.184.216.34');
      });
      const response = Readable.from([Buffer.from(body)]) as Readable & { headers: typeof headers; statusCode: number };
      response.headers = headers;
      response.statusCode = statusCode;
      callback(response);
    };
    request.destroy = (error) => { if (error) request.emit('error', error); };
    return request;
  });
}

describe('public JD import', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]); });

  it.each(['127.0.0.1', '10.0.0.1', '169.254.169.254', '100.64.0.1', '192.0.2.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '2001:db8::1', '2002:7f00:1::'])('rejects non-public address %s', (address) => {
    expect(isPublicJdAddress(address)).toBe(false);
  });
  it.each(['93.184.216.34', '2606:4700:4700::1111'])('accepts public address %s', (address) => expect(isPublicJdAddress(address)).toBe(true));

  it.each(['http://jobs.example.org', 'https://user:pass@jobs.example.org', 'https://jobs.example.org:8443', 'https://localhost', 'https://127.0.0.1', 'https://[::1]'])('rejects unsafe URL %s before connecting', async (url) => {
    await expect(importPublicJdUrl(url)).rejects.toThrow();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it('rejects mixed public/private DNS answers', async () => {
    mocks.lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }, { address: '10.1.2.3', family: 4 }]);
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it('pins DNS to the validated IP and returns inert text without scripts or forms', async () => {
    respond('<main><h1>Backend Developer</h1><p>Required: Java and SQL, có kinh nghiệm phát triển API.</p><script>secret injection()</script><form>password</form></main>');
    const text = await importPublicJdUrl('https://jobs.example.org');
    expect(text).toContain('Java and SQL');
    expect(text).toContain('có kinh nghiệm');
    expect(text).not.toMatch(/injection|password/);
    expect(mocks.request.mock.calls[0][1].headers).not.toHaveProperty('authorization');
  });
  it('revalidates redirect destinations before connecting', async () => {
    respond('', { location: 'https://169.254.169.254/latest/meta-data' }, 302);
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it('rejects binary MIME and excessive decompressed body', async () => {
    respond('file', { 'content-type': 'application/pdf' });
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
    respond('x'.repeat(2 * 1024 * 1024 + 1), { 'content-type': 'text/plain' });
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
  });
  it('bounds compressed responses and decodes valid gzip text', async () => {
    respond(gzipSync('Required: Java and SQL for building public APIs.'), { 'content-type': 'text/plain', 'content-encoding': 'gzip' });
    expect(await importPublicJdUrl('https://jobs.example.org')).toContain('Java and SQL');
    respond(gzipSync('x'.repeat(2 * 1024 * 1024 + 1)), { 'content-type': 'text/plain', 'content-encoding': 'gzip' });
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
  });
  it('stops after three revalidated redirects', async () => {
    for (let index = 0; index < 4; index++) respond('', { location: `/job/${index}` }, 302);
    await expect(importPublicJdUrl('https://jobs.example.org')).rejects.toThrow();
    expect(mocks.request).toHaveBeenCalledTimes(4);
    expect(mocks.lookup).toHaveBeenCalledTimes(4);
  });
  it('rejects scan/empty pages and normalizes bounded HTML', () => {
    expect(() => extractJdText('<script>hidden text</script>')).toThrow();
    expect(extractJdText('<article><h1>Kỹ sư</h1><p>Yêu cầu Java và SQL, xây dựng API backend.</p></article>')).toContain('Yêu cầu Java');
  });
  it('reads inert JobPosting JSON-LD before unrelated page text without following URLs', () => {
    const posting = { '@type': 'JobPosting', title: 'Kỹ sư Backend', description: '<p>Yêu cầu Java và SQL để phát triển API.</p>', skills: ['Git', 'Docker'], url: 'https://169.254.169.254/private' };
    const html = `<script type="application/ld+json">${JSON.stringify({ '@graph': [posting] })}</script><main>Unrelated promotion that must not replace the advertised job requirements.</main>`;
    const text = extractJdText(html);
    expect(text).toContain('Yêu cầu Java và SQL');
    expect(text).toContain('Docker');
    expect(text).not.toMatch(/Unrelated|169\.254/);
    expect(() => extractJdText('<script type="application/ld+json">{bad</script><p>Required Java and SQL for backend API development.</p>')).not.toThrow();
  });
});
