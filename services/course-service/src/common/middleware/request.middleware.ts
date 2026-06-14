import { Injectable, NestMiddleware } from '@nestjs/common';
import { logger } from '@lms/logger';
import type { Request } from '../http.js';

type NextFunction = () => void;

@Injectable()
export class FaultInjectionMiddleware implements NestMiddleware {
  async use(req: Request, _res: unknown, next: NextFunction): Promise<void> {
    const delayMs = Number(process.env.COURSE_FAULT_DELAY_MS || 0);
    const path = req.path || req.url || '';
    if (process.env.FAULT_INJECTION_ENABLED === 'true' && delayMs > 0 && path.startsWith('/internal/')) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    next();
  }
}

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  use(req: Request, _res: unknown, next: NextFunction): void {
    logger.info({ method: req.method, url: req.url, traceId: req.headers['x-trace-id'] }, 'Incoming request');
    next();
  }
}
