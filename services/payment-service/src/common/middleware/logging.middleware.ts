import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '@lms/logger';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    logger.info(
      { method: req.method, url: req.url, traceId: req.headers['x-trace-id'] },
      '[PAYMENT] Incoming',
    );
    next();
  }
}
