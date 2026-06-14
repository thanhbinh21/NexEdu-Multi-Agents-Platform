import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import crypto from 'node:crypto';

export const TraceId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return (request.headers['x-trace-id'] as string) || crypto.randomUUID();
  },
);
