import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { logger, safeLogTraceId } from '@lms/logger';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const traceId = safeLogTraceId(req.headers['x-trace-id']);
    logger.info(
      { event: 'http.request.received', method: req.method, ...(traceId ? { traceId } : {}) },
      'Incoming request',
    );
    next();
  }
}
