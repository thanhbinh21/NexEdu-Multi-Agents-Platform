import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { type Observable, tap } from 'rxjs';

export type HeaderValue = string | string[] | undefined;

export interface UserContext {
  userId: string;
  userRole: string;
  userEmail?: string;
}

export interface Request {
  headers: Record<string, HeaderValue>;
  params: Record<string, string>;
  query: Record<string, unknown>;
  body?: unknown;
  method: string;
  url: string;
  path?: string;
  user?: UserContext;
  internalCaller?: string;
  responseStatusCode?: number;
  [key: string]: unknown;
}

export interface Response {
  locals: Record<string, unknown>;
  status(statusCode: number): Response;
  json<T>(body: T): any;
}

export type RequestHandler = (req: Request, res: Response) => unknown | Promise<unknown>;

export function readHeaderValue(value: HeaderValue): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

export function createResponseAdapter(req: Request): Response {
  const response: Response = {
    locals: {
      userId: req.user?.userId || readHeaderValue(req.headers['x-user-id']),
      userRole: req.user?.userRole || readHeaderValue(req.headers['x-user-role']),
      userEmail: req.user?.userEmail || readHeaderValue(req.headers['x-user-email']),
      internalCaller: req.internalCaller,
    },
    status(statusCode: number): Response {
      req.responseStatusCode = statusCode;
      return response;
    },
    json<T>(body: T): T {
      req.responseStatusCode ??= 200;
      return body;
    },
  };

  return response;
}

@Injectable()
export class ResponseStatusInterceptor implements NestInterceptor {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<unknown>();

    return next.handle().pipe(
      tap(() => {
        if (!req.responseStatusCode) return;

        const adapter = this.adapterHost.httpAdapter as {
          status?: (response: unknown, statusCode: number) => unknown;
        };

        if (typeof adapter.status === 'function') {
          adapter.status(res, req.responseStatusCode);
        }
      }),
    );
  }
}
