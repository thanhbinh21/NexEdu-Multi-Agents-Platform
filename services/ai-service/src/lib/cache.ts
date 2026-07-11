import { createClient, type RedisClientType } from 'redis';
import { logger } from './logger';
import { AI_SERVICE_ENV } from './env';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const memoryTimers = new Map<string, ReturnType<typeof setTimeout>>();

let redisClient: RedisClientType | null = null;
let redisReady = false;

function createRedisClient(): RedisClientType | null {
  const redisUrl = AI_SERVICE_ENV.CACHE_REDIS_URL || AI_SERVICE_ENV.REDIS_URL;
  if (!redisUrl) return null;
  try {
    const client = createClient({
      url: redisUrl,
      socket: {
        tls: redisUrl.startsWith('rediss://'),
        rejectUnauthorized: false,
      },
    }) as RedisClientType;

    client.on('error', (err: Error) => {
      logger.warn({ err: err.message }, '[CACHE] Redis error');
      redisReady = false;
    });
    client.on('ready', () => {
      redisReady = true;
    });
    return client;
  } catch {
    return null;
  }
}

async function initRedis(): Promise<void> {
  if (redisClient) return;
  redisClient = createRedisClient();
  if (!redisClient) return;

  try {
    await redisClient.connect();
    redisReady = true;
    logger.info('[CACHE] Redis connected');
  } catch (err) {
    redisReady = false;
    logger.warn({ err }, '[CACHE] Redis connect failed — using memory cache');
  }
}

async function closeRedis(): Promise<void> {
  if (!redisClient) return;
  try {
    await redisClient.quit();
  } catch {
    // ignore
  }
  redisClient = null;
  redisReady = false;
}

async function cacheGet<T>(key: string): Promise<T | null> {
  if (redisClient && redisReady) {
    try {
      const raw = await redisClient.get(key);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        logger.debug({ key }, '[CACHE] Redis hit');
        return parsed;
      }
    } catch {
      // fall through to memory
    }
  }

  const entry = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (entry && entry.expiresAt > Date.now()) {
    logger.debug({ key }, '[CACHE] Memory hit');
    return entry.value;
  }
  if (entry) {
    memoryCache.delete(key);
  }
  return null;
}

async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  if (redisClient && redisReady) {
    try {
      await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
      return;
    } catch {
      // fall through to memory
    }
  }

  const expiresAt = Date.now() + ttlSeconds * 1000;
  memoryCache.set(key, { value, expiresAt });

  const existing = memoryTimers.get(key);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    memoryCache.delete(key);
    memoryTimers.delete(key);
  }, ttlSeconds * 1000);
  memoryTimers.set(key, timer);
}

async function cacheInvalidate(key: string): Promise<void> {
  if (redisClient && redisReady) {
    try {
      await redisClient.del(key);
    } catch {
      // ignore
    }
  }
  memoryCache.delete(key);
  const t = memoryTimers.get(key);
  if (t) {
    clearTimeout(t);
    memoryTimers.delete(key);
  }
}

async function cacheInvalidatePattern(pattern: string): Promise<void> {
  if (redisClient && redisReady) {
    try {
      const keys: string[] = [];
      for await (const key of redisClient.scanIterator({ MATCH: pattern, COUNT: 100 })) {
        keys.push(key);
      }
      if (keys.length > 0) {
        await redisClient.del(keys);
      }
    } catch {
      // ignore
    }
  }

  const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
  for (const key of memoryCache.keys()) {
    if (regex.test(key)) {
      memoryCache.delete(key);
      const t = memoryTimers.get(key);
      if (t) {
        clearTimeout(t);
        memoryTimers.delete(key);
      }
    }
  }
}

async function cachePing(): Promise<boolean> {
  if (!redisClient || !redisReady) return false;
  try {
    const result = await redisClient.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}

export { initRedis, closeRedis, cacheGet, cacheSet, cacheInvalidate, cacheInvalidatePattern, cachePing };
