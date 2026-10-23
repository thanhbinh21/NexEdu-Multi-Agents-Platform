import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import type { IncomingMessage } from 'node:http';
import type { Readable } from 'node:stream';
import ipaddr from 'ipaddr.js';
import { load } from 'cheerio';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 24_000;

export class JdImportError extends Error {
  constructor(message: string) { super(message); this.name = 'JdImportError'; }
}

export function isPublicJdAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    return !address.includes('%') && parsed.range() === 'unicast';
  } catch { return false; }
}

function publicUrl(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new JdImportError('URL không hợp lệ.'); }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (value.length > 2048 || url.protocol !== 'https:' || url.username || url.password
    || (url.port && url.port !== '443') || host === 'localhost' || host.endsWith('.localhost')
    || host.endsWith('.local') || !host.includes('.') && !isIP(host)
    || isIP(host) && !isPublicJdAddress(host)) {
    throw new JdImportError('Chỉ hỗ trợ URL HTTPS công khai, không có thông tin đăng nhập.');
  }
  url.hash = '';
  return url;
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new JdImportError('Trang tuyển dụng phản hồi quá chậm. Hãy dán text JD.'));
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function fetchHop(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const answers = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) }]
    : await abortable(lookup(hostname, { all: true, verbatim: true }), signal);
  if (!answers.length || answers.some(answer => !isPublicJdAddress(answer.address))) {
    throw new JdImportError('Địa chỉ trang tuyển dụng không thuộc mạng công khai.');
  }
  const selected = answers[0]!;
  return new Promise((resolve, reject) => {
    // Pin the validated address; HTTPS still verifies the original hostname certificate.
    const req = request(url, {
      method: 'GET', signal, agent: false, family: selected.family,
      lookup: (_hostname, options, callback) => {
        if (typeof options === 'object' && options.all) callback(null, [selected] as never);
        else callback(null, selected.address, selected.family);
      },
      headers: { accept: 'text/html, text/plain;q=0.9', 'accept-encoding': 'gzip, deflate, br', 'user-agent': 'NexEdu-JD-Importer/1.0' },
      maxHeaderSize: 16 * 1024,
    }, resolve);
    req.once('error', () => reject(new JdImportError('Không thể đọc trang tuyển dụng. Hãy dán text JD.')));
    req.end();
  });
}

async function readBody(response: IncomingMessage, signal: AbortSignal): Promise<string> {
  if (Number(response.headers['content-length']) > MAX_BYTES) {
    response.destroy();
    throw new JdImportError('Trang vượt giới hạn 2 MiB. Hãy dán phần text JD.');
  }
  const encoding = response.headers['content-encoding']?.toLowerCase();
  let stream: Readable = response;
  if (encoding && encoding !== 'identity') {
    const decoder = encoding === 'gzip' ? createGunzip() : encoding === 'br' ? createBrotliDecompress() : encoding === 'deflate' ? createInflate() : null;
    if (!decoder) { response.destroy(); throw new JdImportError('Định dạng nén của trang không được hỗ trợ.'); }
    response.once('error', error => decoder.destroy(error));
    stream = response.pipe(decoder);
  }
  let wireBytes = 0;
  const abort = () => { response.destroy(); stream.destroy(new JdImportError('Trang phản hồi quá chậm.')); };
  response.on('data', (chunk: Buffer) => { wireBytes += chunk.length; if (wireBytes > MAX_BYTES) abort(); });
  signal.addEventListener('abort', abort, { once: true });
  try {
    const chunks: Buffer[] = [];
    let bytes = 0;
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (signal.aborted || bytes > MAX_BYTES) throw new JdImportError('Trang vượt giới hạn thời gian hoặc 2 MiB sau giải nén.');
      chunks.push(buffer);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    signal.removeEventListener('abort', abort);
    stream.destroy();
    response.destroy();
  }
}

export function extractJdText(html: string): string {
  let $ = load(html);
  let structuredText = '';
  $('script[type="application/ld+json"]').each((_index, element) => {
    if (structuredText) return;
    try {
      const pending: unknown[] = [JSON.parse($(element).text())];
      for (let visited = 0; pending.length && visited < 1000; visited++) {
        const value = pending.shift();
        if (Array.isArray(value)) { pending.push(...value.slice(0, 100)); continue; }
        if (!value || typeof value !== 'object') continue;
        const record = value as Record<string, unknown>;
        const types = Array.isArray(record['@type']) ? record['@type'] : [record['@type']];
        if (types.some(type => typeof type === 'string' && /(?:^|\/)JobPosting$/.test(type))) {
          structuredText = ['title', 'description', 'skills', 'qualifications', 'responsibilities'].flatMap(key => {
            const field = record[key];
            return typeof field === 'string' ? [field] : Array.isArray(field) ? field.filter((part): part is string => typeof part === 'string') : [];
          }).join('\n');
          break;
        }
        if (record['@graph']) pending.push(record['@graph']);
      }
    } catch { /* Malformed structured data falls back to inert visible text. */ }
  });
  if (structuredText) $ = load(structuredText);
  $('script,style,noscript,iframe,form,nav,header,footer,svg,canvas,template,[hidden],[aria-hidden="true"]').remove();
  $('br').replaceWith('\n');
  $('p,li,h1,h2,h3,h4,section,div').append('\n');
  const content = $('main,article,[role="main"]').first();
  const text = (content.length ? content.text() : $.root().text()).replace(/[\t \r]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
  if (text.length < 30) throw new JdImportError('Không tìm thấy text JD. Trang có thể yêu cầu đăng nhập hoặc JavaScript; hãy dán text.');
  if (text.length > MAX_TEXT) throw new JdImportError('Text trang quá dài. Hãy dán riêng nội dung JD (tối đa 24.000 ký tự).');
  return text;
}

let activeImports = 0;

export async function importPublicJdUrl(value: string): Promise<string> {
  if (activeImports >= 8) throw new JdImportError('Hệ thống nhập JD đang bận. Hãy thử lại hoặc dán text.');
  activeImports++;
  try {
    let url = publicUrl(value);
    const signal = AbortSignal.timeout(8_000);
    for (let hop = 0; hop <= 3; hop++) {
      const response = await fetchHop(url, signal);
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        const location = response.headers.location;
        response.destroy();
        if (!location || hop === 3) throw new JdImportError('Trang chuyển hướng quá nhiều lần. Hãy dán text JD.');
        url = publicUrl(new URL(location, url).href);
        continue;
      }
      const mime = response.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
      if (status !== 200 || !['text/html', 'text/plain', 'application/xhtml+xml'].includes(mime ?? '')) {
        response.destroy();
        throw new JdImportError('Trang không trả text JD công khai. PDF cần được chọn bằng chức năng nhập PDF.');
      }
      const body = await readBody(response, signal);
      if (mime === 'text/plain') {
        const text = body.trim();
        if (text.length < 30 || text.length > MAX_TEXT) throw new JdImportError('Text JD cần từ 30 đến 24.000 ký tự.');
        return text;
      }
      return extractJdText(body);
    }
    throw new JdImportError('Không thể đọc JD.');
  } catch (error) {
    if (error instanceof JdImportError) throw error;
    throw new JdImportError('Không thể đọc trang tuyển dụng. Hãy dán text JD.');
  } finally { activeImports--; }
}
