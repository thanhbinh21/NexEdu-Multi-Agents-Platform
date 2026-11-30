import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import type { IncomingMessage } from 'node:http';
import type { Readable } from 'node:stream';
import ipaddr from 'ipaddr.js';

export type PinnedHttpErrorCode =
  | 'INVALID_URL'
  | 'NON_PUBLIC_ADDRESS'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'TRANSPORT_ERROR'
  | 'TOO_LARGE'
  | 'UNSUPPORTED_ENCODING'
  | 'UNSUPPORTED_MIME';

export class PinnedHttpError extends Error {
  constructor(
    readonly code: PinnedHttpErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PinnedHttpError';
  }
}

export function isPublicIpAddress(address: string): boolean {
  try {
    const parsed = ipaddr.parse(address);
    return !address.includes('%') && parsed.range() === 'unicast';
  } catch {
    return false;
  }
}

export function validatePublicHttpsUrl(value: string, maxLength = 2048): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PinnedHttpError('INVALID_URL', 'URL không hợp lệ.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    value.length > maxLength ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443') ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    (!host.includes('.') && !isIP(host)) ||
    (isIP(host) && !isPublicIpAddress(host))
  ) {
    throw new PinnedHttpError('INVALID_URL', 'Chỉ hỗ trợ URL HTTPS công khai, không có thông tin đăng nhập.');
  }
  url.hash = '';
  return url;
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new PinnedHttpError('ABORTED', 'Yêu cầu đã bị hủy hoặc quá thời gian.'));
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

export interface FetchPinnedHttpsOptions {
  signal: AbortSignal;
  method?: 'GET' | 'POST';
  body?: string;
  headers?: Record<string, string>;
  maxHeaderSize?: number;
  lookupFn?: typeof lookup;
  requestFn?: typeof request;
}

export async function fetchPinnedHttps(url: URL, options: FetchPinnedHttpsOptions): Promise<IncomingMessage> {
  const lookupImpl = options.lookupFn ?? lookup;
  const requestImpl = options.requestFn ?? request;
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const answers = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) }]
    : await abortable(lookupImpl(hostname, { all: true, verbatim: true }), options.signal);

  if (!answers.length || answers.some((answer) => !isPublicIpAddress(answer.address))) {
    throw new PinnedHttpError('NON_PUBLIC_ADDRESS', 'Địa chỉ đích không thuộc mạng công khai.');
  }

  const selected = answers[0]!;
  return new Promise((resolve, reject) => {
    // Pin the validated address; HTTPS still verifies the original hostname certificate.
    const req = requestImpl(
      url,
      {
        method: options.method ?? 'GET',
        signal: options.signal,
        agent: false,
        family: selected.family,
        lookup: (_hostname, lookupOptions, callback) => {
          if (typeof lookupOptions === 'object' && lookupOptions.all) {
            callback(null, [selected] as never);
          } else {
            callback(null, selected.address, selected.family);
          }
        },
        headers: options.headers ?? {
          accept: 'text/html, text/plain;q=0.9',
          'accept-encoding': 'gzip, deflate, br',
          'user-agent': 'NexEdu-PinnedHttp/1.0',
        },
        maxHeaderSize: options.maxHeaderSize ?? 16 * 1024,
      },
      resolve,
    );
    req.once('error', () => reject(new PinnedHttpError('TRANSPORT_ERROR', 'Không thể kết nối tới nguồn công khai.')));
    req.end(options.body);
  });
}

export interface ReadBoundedBodyOptions {
  signal: AbortSignal;
  maxWireBytes: number;
  maxDecodedBytes: number;
  onChunk?: (chunk: Uint8Array) => void;
}

export async function readBoundedResponseBody(
  response: IncomingMessage,
  options: ReadBoundedBodyOptions,
): Promise<string> {
  if (Number(response.headers['content-length']) > options.maxWireBytes) {
    response.destroy();
    throw new PinnedHttpError('TOO_LARGE', 'Nội dung vượt giới hạn dung lượng cho phép.');
  }

  const encoding = response.headers['content-encoding']?.toLowerCase();
  let stream: Readable = response;
  if (encoding && encoding !== 'identity') {
    const decoder =
      encoding === 'gzip'
        ? createGunzip()
        : encoding === 'br'
          ? createBrotliDecompress()
          : encoding === 'deflate'
            ? createInflate()
            : null;
    if (!decoder) {
      response.destroy();
      throw new PinnedHttpError('UNSUPPORTED_ENCODING', 'Định dạng nén không được hỗ trợ.');
    }
    response.once('error', (error) => decoder.destroy(error));
    stream = response.pipe(decoder);
  }

  let wireBytes = 0;
  let abortedError: PinnedHttpError | null = null;
  const abort = (err: PinnedHttpError) => {
    abortedError = err;
    response.destroy();
    if (stream !== response) stream.destroy(err);
  };
  const onSignalAbort = () => abort(new PinnedHttpError('ABORTED', 'Phản hồi quá chậm hoặc đã bị hủy.'));

  if (stream !== response) {
    response.on('data', (chunk: Buffer) => {
      wireBytes += chunk.length;
      if (wireBytes > options.maxWireBytes) {
        abort(new PinnedHttpError('TOO_LARGE', 'Dung lượng truyền tải vượt giới hạn cho phép.'));
      }
    });
  }
  options.signal.addEventListener('abort', onSignalAbort, { once: true });

  try {
    const chunks: Buffer[] = [];
    let decodedBytes = 0;
    for await (const chunk of stream) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (stream === response) {
        wireBytes += buffer.length;
        if (wireBytes > options.maxWireBytes) {
          throw new PinnedHttpError('TOO_LARGE', 'Dung lượng truyền tải vượt giới hạn cho phép.');
        }
      }
      decodedBytes += buffer.length;
      if (options.signal.aborted) {
        throw new PinnedHttpError('ABORTED', 'Phản hồi quá chậm hoặc đã bị hủy.');
      }
      if (decodedBytes > options.maxDecodedBytes) {
        throw new PinnedHttpError('TOO_LARGE', 'Nội dung sau giải nén vượt giới hạn cho phép.');
      }
      if (options.onChunk) options.onChunk(buffer);
      else chunks.push(buffer);
    }
    if (abortedError) throw abortedError;
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    options.signal.removeEventListener('abort', onSignalAbort);
    if (stream !== response) stream.destroy();
    response.destroy();
  }
}
