import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export const TraceId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<{ headers: Record<string, unknown> }>();
    const header = request.headers['x-trace-id'];
    if (typeof header === 'string' && header.length > 0) return header;
    return randomUUID();
  },
);
