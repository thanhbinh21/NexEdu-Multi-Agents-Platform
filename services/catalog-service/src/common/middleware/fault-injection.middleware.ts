import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request } from '../http.js';

type NextFunction = () => void;

export function isCourseFaultInjectionEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production'
    && env.FAULT_INJECTION_ENABLED === 'true'
    && Number(env.COURSE_FAULT_DELAY_MS || 0) > 0;
}

@Injectable()
export class FaultInjectionMiddleware implements NestMiddleware {
  async use(req: Request, _res: unknown, next: NextFunction): Promise<void> {
    const delayMs = Number(process.env.COURSE_FAULT_DELAY_MS || 0);
    const path = req.path || req.url || '';
    if (isCourseFaultInjectionEnabled(process.env) && path.startsWith('/internal/courses/')) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, delayMs);
      });
    }
    next();
  }
}
