import { createClient, RedisClientType } from 'redis';
import { logger } from '@lms/logger';

let redisClient: RedisClientType | null = null;

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 ngay

/** Khoi tao ket noi Redis cho session storage */
export async function initRedis(redisUrl: string): Promise<RedisClientType> {
  if (redisClient) return redisClient;

  // Upstash dung rediss:// (TLS) — node-redis tu xu ly khi url bat dau bang rediss://
  redisClient = createClient({
    url: redisUrl,
    socket: {
      tls: redisUrl.startsWith('rediss://'),
      reconnectStrategy: (retries) => {
        if (retries > 3) {
          logger.warn('[Auth Redis] Qua 3 lan retry ket noi that bai — ngung thu lai de tranh spam log');
          return false; // Ngung retry vo tan
        }
        return Math.min(retries * 500, 2000);
      },
    },
  });

  redisClient.on('error', () => {
    logger.error({ code: 'REDIS_CONNECTION_ERROR' }, 'Loi ket noi Redis');
  });

  redisClient.on('connect', () => {
    logger.info('Redis da ket noi thanh cong');
  });

  try {
    await redisClient.connect();
  } catch {
    logger.error({ code: 'REDIS_STARTUP_CONNECT_FAILED' }, 'Khong the ket noi Redis — service se chay khong co session cache');
    redisClient = null;
    return null as unknown as RedisClientType;
  }
  return redisClient;
}

/**
 * Luu session nguoi dung vao Redis
 * TTL mac dinh 7 ngay (trung voi refresh token)
 */
export async function setSession(
  userId: string,
  sessionData: Record<string, any>,
  ttlSeconds: number = SESSION_TTL_SECONDS,
) {
  if (!redisClient?.isReady) {
    logger.warn('[Auth Redis] Session cache unavailable; skipping session cache write');
    return;
  }

  try {
    await redisClient.setEx('session:' + userId, Math.max(1, ttlSeconds), JSON.stringify(sessionData));
    logger.debug({ code: 'SESSION_CACHE_WRITTEN' }, 'Session da luu vao Redis');
  } catch {
    logger.warn({ code: 'SESSION_CACHE_WRITE_FAILED' }, 'Auth session cache write failed');
  }
}

/** Lay session tu Redis */
export async function getSession(userId: string): Promise<Record<string, any> | null> {
  if (!redisClient?.isReady) {
    logger.warn({ code: 'SESSION_CACHE_UNAVAILABLE' }, 'Auth session cache unavailable; skipping session cache read');
    return null;
  }

  try {
    const data = await redisClient.get('session:' + userId);
    if (!data) return null;
    return JSON.parse(data);
  } catch {
    logger.warn({ code: 'SESSION_CACHE_READ_FAILED' }, 'Auth session cache read failed');
    return null;
  }
}

/** Xoa session (logout) */
export async function deleteSession(userId: string) {
  if (!redisClient?.isReady) {
    logger.warn({ code: 'SESSION_CACHE_UNAVAILABLE' }, 'Auth session cache unavailable; skipping session cache delete');
    return;
  }

  try {
    await redisClient.del('session:' + userId);
    logger.debug({ code: 'SESSION_CACHE_DELETED' }, 'Session da xoa');
  } catch {
    logger.warn({ code: 'SESSION_CACHE_DELETE_FAILED' }, 'Auth session cache delete failed');
  }
}
/** Dong ket noi Redis */
export async function closeRedis() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    logger.info('Redis da dong ket noi');
  }
}

export function getRedisClient(): RedisClientType | null {
  return redisClient;
}

export async function markRefreshTokenRotated(tokenHash: string, ttlSeconds: number): Promise<boolean> {
  if (!redisClient?.isReady) return false;
  try {
    return (await redisClient.set(`auth:refresh-rotated:${tokenHash}`, '1', { EX: Math.max(1, ttlSeconds) })) === 'OK';
  } catch {
    return false;
  }
}

/** null means Redis is unavailable, false means the token was never rotated here. */
export async function wasRefreshTokenRotated(tokenHash: string): Promise<boolean | null> {
  if (!redisClient?.isReady) return null;
  try {
    return (await redisClient.get(`auth:refresh-rotated:${tokenHash}`)) === '1';
  } catch {
    return null;
  }
}
