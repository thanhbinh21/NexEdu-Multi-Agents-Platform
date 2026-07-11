import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';
import { StorageService } from '../../storage/storage.service.js';

@Injectable()
export class LocalUploadRoutesGuard implements CanActivate {
  constructor(private readonly storageService: StorageService) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.storageService.shouldEnableLocalRoutes()) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const headers = req.headers as Record<string, string | string[] | undefined>;
    const rawTrace = headers['x-trace-id'];
    const traceId = Array.isArray(rawTrace) ? rawTrace[0] || 'unknown' : rawTrace || 'unknown';
    const body: ApiResponse<null> = {
      success: false,
      code: 404,
      message: `Route ${req.method} ${req.path} not found`,
      data: null,
      trace_id: traceId,
    };
    throw new HttpException(body, HttpStatus.NOT_FOUND);
  }
}
