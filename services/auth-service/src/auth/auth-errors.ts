import { HttpException } from '@nestjs/common';
import type { ApiResponse, AuthErrorData, AuthErrorReason } from '@lms/types';

export function authException(
  status: number,
  reason: AuthErrorReason,
  message: string,
  traceId: string,
  details: Omit<AuthErrorData, 'reason'> = {},
): HttpException {
  const response: ApiResponse<AuthErrorData> = {
    success: false,
    code: status,
    message,
    data: { reason, ...details },
    trace_id: traceId,
  };
  return new HttpException(response, status);
}
