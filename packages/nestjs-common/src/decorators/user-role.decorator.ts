import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const UserRole = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<{
      userRole?: string;
      user?: { userRole?: string };
    }>();
    return request.userRole || request.user?.userRole || '';
  },
);
