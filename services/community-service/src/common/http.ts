import { HttpException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export type HeaderValue = string | string[] | undefined;

export interface CommunityUserContext {
  userId: string;
  userRole: string;
  userEmail: string;
}

export interface CommunityRequest {
  headers: Record<string, HeaderValue>;
  query: Record<string, unknown>;
  body?: unknown;
  params: Record<string, string>;
  method?: string;
  url?: string;
  user?: CommunityUserContext;
}

export function readHeaderValue(value: HeaderValue): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

export function getTraceId(req: Pick<CommunityRequest, 'headers'>): string {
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
