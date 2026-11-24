import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { IncomingMessage } from 'node:http';
import {
  PinnedHttpError,
  fetchPinnedHttps,
  isPublicIpAddress,
  readBoundedResponseBody,
  validatePublicHttpsUrl,
} from '@lms/nestjs-common';
import { load } from 'cheerio';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 24_000;

export class JdImportError extends Error {
  constructor(message: string) { super(message); this.name = 'JdImportError'; }
}

export function isPublicJdAddress(address: string): boolean {
  return isPublicIpAddress(address);
}

function mapPinnedError(error: unknown, fallbackMessage: string): JdImportError {
  if (error instanceof JdImportError) return error;
  if (error instanceof PinnedHttpError) {
    if (error.code === 'INVALID_URL') return new JdImportError('Chỉ hỗ trợ URL HTTPS công khai, không có thông tin đăng nhập.');
    if (error.code === 'NON_PUBLIC_ADDRESS') return new JdImportError('Địa chỉ trang tuyển dụng không thuộc mạng công khai.');
    if (error.code === 'TOO_LARGE') return new JdImportError('Trang vượt giới hạn 2 MiB. Hãy dán phần text JD.');
    if (error.code === 'UNSUPPORTED_ENCODING') return new JdImportError('Định dạng nén của trang không được hỗ trợ.');
    if (error.code === 'ABORTED' || error.code === 'TIMEOUT') return new JdImportError('Trang tuyển dụng phản hồi quá chậm. Hãy dán text JD.');
  }
  return new JdImportError(fallbackMessage);
}

function publicUrl(value: string): URL {
  try {
    return validatePublicHttpsUrl(value);
  } catch (error) {
    throw mapPinnedError(error, 'URL không hợp lệ.');
  }
}

async function fetchHop(url: URL, signal: AbortSignal): Promise<IncomingMessage> {
  try {
    return await fetchPinnedHttps(url, {
      signal,
      lookupFn: lookup,
      requestFn: request,
      headers: {
        accept: 'text/html, text/plain;q=0.9',
        'accept-encoding': 'gzip, deflate, br',
        'user-agent': 'NexEdu-JD-Importer/1.0',
      },
      maxHeaderSize: 16 * 1024,
    });
  } catch (error) {
    throw mapPinnedError(error, 'Không thể đọc trang tuyển dụng. Hãy dán text JD.');
  }
}

async function readBody(response: IncomingMessage, signal: AbortSignal): Promise<string> {
  try {
    return await readBoundedResponseBody(response, {
      signal,
      maxWireBytes: MAX_BYTES,
      maxDecodedBytes: MAX_BYTES,
    });
  } catch (error) {
    throw mapPinnedError(error, 'Phản hồi quá chậm hoặc vượt giới hạn.');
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
