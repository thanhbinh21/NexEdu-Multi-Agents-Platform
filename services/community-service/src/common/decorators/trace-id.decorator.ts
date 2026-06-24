import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export const TraceId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    const traceId = request.headers['x-trace-id'];
    if (Array.isArray(traceId)) {
      return traceId[0] || randomUUID();
    }
    return traceId || randomUUID();
  },
);
