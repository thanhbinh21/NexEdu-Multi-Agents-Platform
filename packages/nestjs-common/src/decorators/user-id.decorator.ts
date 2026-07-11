import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const UserId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<{
      userId?: string;
      user?: { userId?: string };
    }>();
    return request.userId || request.user?.userId || '';
  },
);
