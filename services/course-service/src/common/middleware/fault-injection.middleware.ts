import { Injectable, NestMiddleware } from '@nestjs/common';
import type { Request } from '../http.js';

type NextFunction = () => void;

export function isPhase5CourseFaultInjectionEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV !== 'production'
    && env.FAULT_INJECTION_ENABLED === 'true'
    && env.PHASE5_DISPOSABLE_MODE === 'true'
    && env.PHASE5_FAULT_STAGE === 'COURSE_DEPENDENCY_BEFORE_SIGNAL'
    && Number(env.COURSE_FAULT_DELAY_MS || 0) > 0;
}

@Injectable()
export class FaultInjectionMiddleware implements NestMiddleware {
  async use(req: Request, _res: unknown, next: NextFunction): Promise<void> {
    const delayMs = Number(process.env.COURSE_FAULT_DELAY_MS || 0);
    const path = req.path || req.url || '';
    if (isPhase5CourseFaultInjectionEnabled(process.env) && path.startsWith('/internal/courses/')) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    next();
  }
}
