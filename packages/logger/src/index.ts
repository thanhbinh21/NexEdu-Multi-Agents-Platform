import pino from 'pino';

const UUID_TRACE_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function safeLogTraceId(value: unknown): string | undefined {
  const traceId = Array.isArray(value) ? value[0] : value;
  return typeof traceId === 'string' && UUID_TRACE_ID.test(traceId) ? traceId : undefined;
}

// Chi dung pino-pretty trong moi truong dev, production dung JSON mac dinh
export function createLoggerOptions(nodeEnv = process.env.NODE_ENV) {
  return {
    level: process.env.LOG_LEVEL || 'info',
    redact: {
      paths: [
        'authorization', 'cookie', 'password', 'token', 'otp', 'secret',
        'err', 'error', 'exception',
        '*.authorization', '*.cookie', '*.password', '*.token', '*.otp', '*.secret', '*.err', '*.error', '*.exception',
        '*.*.err', '*.*.error', '*.*.exception',
        'headers.authorization', 'headers.cookie', 'request.headers.authorization', 'request.headers.cookie',
      ],
      censor: '[REDACTED]',
    },
    formatters: {
      log(object: Record<string, unknown>) {
        const safeObject = { ...object };
        for (const key of ['traceId', 'trace_id'] as const) {
          if (!(key in safeObject)) continue;
          const traceId = safeLogTraceId(safeObject[key]);
          if (traceId) safeObject[key] = traceId;
          else delete safeObject[key];
        }
        return safeObject;
      },
    },
    ...(nodeEnv !== 'production' && {
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    }),
  };
}

export const logger = pino(createLoggerOptions());

export function shutdownTelemetry(): Promise<void> {
  return import('./telemetry').then(({ shutdownTelemetry: shutdown }) => shutdown());
}

export default logger;
