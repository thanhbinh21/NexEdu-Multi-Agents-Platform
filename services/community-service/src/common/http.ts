import { HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Request } from 'express';

export type HeaderValue = string | string[] | undefined;

export function readHeaderValue(value: HeaderValue): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

export function getTraceId(req: Request | { headers: Record<string, HeaderValue> }): string {
  return readHeaderValue(req.headers['x-trace-id']) || randomUUID();
}

export function respond<T>(statusCode: number, body: T): T {
  if (statusCode >= 400) {
    throw new HttpException(body as string | Record<string, unknown>, statusCode);
  }

  return body;
}

export function rethrowHttpException(err: unknown): void {
  if (err instanceof HttpException) throw err;
}
