import { createClient, type RedisClientType } from 'redis';
import { logger } from '@lms/logger';

// Redis client dung rieng cho cache (tach biet voi session Redis cua auth-service).
// Key prefix 'cache:' ngan tranh xung dot voi session keys ('session:').
let cacheClient: RedisClientType | null = null;
let isConnected = false;
let initPromise: Promise<void> | null = null;

const STARTUP_CONNECT_TIMEOUT_MS = 5000;
const REDIS_KEEPALIVE_PING_MS = 180_000;
// Upstash Free Tier rejects >1 MB items and catalog already keeps large snapshots in L1 RAM.
const MAX_CACHE_VALUE_BYTES = 512 * 1024;

/** Khoi tao ket noi Redis cho cache layer voi bounded timeout de tranh treo bootstrap */
export async function initCache(redisUrl: string): Promise<void> {
  if (cacheClient && isConnected) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      if (!cacheClient) {
        // Upstash dung rediss:// (TLS) — bat TLS tu dong theo URL scheme
        cacheClient = createClient({
          url: redisUrl,
          pingInterval: REDIS_KEEPALIVE_PING_MS,
          socket: {
            tls: redisUrl.startsWith('rediss://'),
            connectTimeout: STARTUP_CONNECT_TIMEOUT_MS,
            reconnectStrategy: (retries) => {
              // Bounded reconnect backoff to gracefully recover when Upstash serverless closes idle sockets
              return Math.min(retries * 500, 3000);
            },
          },
        }) as RedisClientType;

        cacheClient.on('error', () => {
          // Log loi nhung khong throw — cache loi khong duoc crash service
          logger.error({ code: 'CACHE_REDIS_ERROR' }, 'Cache Redis error');
          isConnected = false;
        });

        cacheClient.on('connect', () => {
          logger.info('[Cache] Redis socket connected');
        });

        cacheClient.on('reconnecting', () => {
          logger.warn('[Cache] Redis reconnecting...');
          isConnected = false;
        });

        cacheClient.on('ready', () => {
          logger.info('[Cache] Redis ready');
          isConnected = true;
        });

        cacheClient.on('end', () => {
          isConnected = false;
        });
      }

      // Bounded initial connect wait: if Redis is unreachable at startup, don't hang service bootstrap
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Redis connection timed out at startup')), STARTUP_CONNECT_TIMEOUT_MS)
      );

      await Promise.race([cacheClient.connect(), timeoutPromise]);
    } catch {
      logger.warn({ code: 'CACHE_REDIS_INITIAL_CONNECT_FAILED' }, 'Cache Redis initial connection failed; background retry continues');
      isConnected = false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Cache-aside pattern:
 *  1. Doc tu Redis (key)
 *  2. HIT → tra ve data tu cache
 *  3. MISS → goi fn(), luu ket qua vao cache, tra ve
 *  4. Redis loi → fallback goi fn() truc tiep (graceful degradation)
 */
export async function cacheGet<T>(
  key: string,
  fn: () => Promise<T>,
  ttlSeconds = 300,
): Promise<T> {
  // Graceful degradation: neu Redis chua init hoac mat ket noi
  if (!cacheClient || !isConnected) {
    return fn();
  }

  try {
    const cached = await cacheClient.get(key);
    if (cached !== null) {
      logger.debug({ key }, '[Cache] HIT');
      return JSON.parse(cached) as T;
    }
  } catch {
    // Cache read loi → fallback ve DB, khong block
  }

  // Cache miss → goi source function
  logger.debug({ key }, '[Cache] MISS');
  const result = await fn();

  // Ghi cache non-blocking va tranh day payload qua lon vao external Free Tier Redis
  if (result !== null && result !== undefined) {
    const serialized = JSON.stringify(result);
    const bytes = Buffer.byteLength(serialized, 'utf8');
    if (bytes > MAX_CACHE_VALUE_BYTES) {
      logger.warn({ code: 'CACHE_VALUE_TOO_LARGE', bytes }, 'Cache write skipped');
    } else {
      cacheClient.setEx(key, ttlSeconds, serialized).catch(() => {
        // Ghi cache loi → bo qua, request van thanh cong
      });
    }
  }

  return result;
}

/**
 * Xoa cache theo danh sach key cu the.
 * Dung sau write operations (update/publish/delete).
 */
export async function cacheInvalidate(...keys: string[]): Promise<void> {
  if (!cacheClient || !isConnected || keys.length === 0) return;
  try {
    await cacheClient.del(keys);
  } catch {
    // Xoa cache loi → bo qua, TTL tu xu ly sau
  }
}

/**
 * Xoa cache theo pattern (vi du: "cache:courses:list:*").
 * Dung SCAN thay vi KEYS de tranh block Redis tren keyspace lon.
 */
export async function cacheInvalidatePattern(pattern: string): Promise<void> {
  if (!cacheClient || !isConnected) return;
  try {
    const keys: string[] = [];
    for await (const key of cacheClient.scanIterator({ MATCH: pattern, COUNT: 100 })) {
      keys.push(key);
    }
    if (keys.length > 0) {
      await cacheClient.del(keys);
    }
  } catch {
    // Pattern delete loi → bo qua
  }
}

/** Ping Redis de kiem tra ket noi (dung cho health check) */
export async function cachePing(): Promise<boolean> {
  if (!cacheClient || !isConnected) return false;
  try {
    const result = await cacheClient.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}

/** Tra ve Redis client cho cac read model can thao tac set/sorted-set rieng. */
export function getCacheClient(): RedisClientType | null {
  if (!cacheClient || !isConnected || !cacheClient.isReady) return null;
  return cacheClient;
}

/** Kiem tra cache da san sang de tranh read model lam crash service khi Redis loi. */
export function isCacheReady(): boolean {
  return Boolean(cacheClient && isConnected && cacheClient.isReady);
}

/** Dong ket noi Redis khi shutdown service */
export async function closeCache(): Promise<void> {
  if (cacheClient) {
    try {
      await cacheClient.quit();
    } catch {
      // Quit co the fail neu da mat ket noi
    }
    cacheClient = null;
    isConnected = false;
  }
}
