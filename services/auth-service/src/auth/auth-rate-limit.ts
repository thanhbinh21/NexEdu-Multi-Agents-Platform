import { createHmac } from 'node:crypto';
import { authException } from './auth-errors';
import { getEnv } from '../lib/env';
import { getRedisClient } from '../lib/redis';

type AuthDiagnosticStage = 'PASSWORD_LOGIN' | 'GOOGLE_CALLBACK';

const EMAIL_ACTION_SCRIPT = `
local short = redis.call('INCR', KEYS[1])
if short == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local daily = redis.call('INCR', KEYS[2])
if daily == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
return { short, daily, redis.call('TTL', KEYS[1]), redis.call('TTL', KEYS[2]) }
`;

const LOGIN_FAILURE_SCRIPT = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
if current >= tonumber(ARGV[2]) then return { -1, redis.call('TTL', KEYS[1]) } end
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('TTL', KEYS[1]) }
`;

function emailKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  const digest = createHmac('sha256', getEnv().AUTH_OTP_SECRET).update(normalized).digest('hex');
  return digest;
}

function unavailable(traceId: string) {
  return authException(503, 'RATE_LIMITER_UNAVAILABLE', 'Xác thực tạm thời chưa khả dụng. Vui lòng thử lại sau.', traceId);
}

function limited(retryAfterSeconds: number, traceId: string) {
  return authException(429, 'RATE_LIMITED', 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.', traceId, {
    retryAfterSeconds: Math.max(1, retryAfterSeconds),
  });
}

function requireRedis(traceId: string) {
  const redis = getRedisClient();
  if (!redis?.isReady) throw unavailable(traceId);
  return redis;
}

/** Shared budget for registration and all email recovery/verification sends. */
export async function consumeEmailActionBudget(email: string, traceId: string): Promise<void> {
  const redis = requireRedis(traceId);
  const hash = emailKey(email);
  let counts: number[];
  try {
    counts = await redis.eval(EMAIL_ACTION_SCRIPT, {
      keys: [`auth:email-action:15m:${hash}`, `auth:email-action:1d:${hash}`],
      arguments: ['900', '3', '86400', '20'],
    }) as number[];
  } catch {
    throw unavailable(traceId);
  }

  const [shortCount, dailyCount, shortTtl, dailyTtl] = counts.map(Number);
  if (shortCount > 3 || dailyCount > 20) {
    throw limited(Math.max(shortCount > 3 ? shortTtl : 0, dailyCount > 20 ? dailyTtl : 0), traceId);
  }
}

/** Reserve before bcrypt so concurrent guesses cannot all pass a stale counter read. */
export async function reserveLoginAttempt(email: string, traceId: string): Promise<void> {
  const redis = requireRedis(traceId);
  const key = `auth:login-failures:15m:${emailKey(email)}`;
  try {
    const [count, ttl] = await redis.eval(LOGIN_FAILURE_SCRIPT, { keys: [key], arguments: ['900', '10'] }) as number[];
    if (Number(count) < 0) throw limited(Number(ttl), traceId);
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) throw error;
    throw unavailable(traceId);
  }
}

/** Both existing and unknown accounts have already reserved this attempt. */
export async function recordLoginFailure(email: string, traceId: string): Promise<void> {
  const redis = requireRedis(traceId);
  try {
    const key = `auth:login-failures:15m:${emailKey(email)}`;
    const [count, ttl] = await Promise.all([redis.get(key), redis.ttl(key)]);
    if (Number(count) >= 10) throw limited(Number(ttl), traceId);
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) throw error;
    throw unavailable(traceId);
  }
}

/** At most one pseudonymous diagnostic per account and stage every 15 minutes. */
export async function claimAuthFailureDiagnostic(identifier: string, stage: AuthDiagnosticStage): Promise<string | null> {
  const accountKey = createHmac('sha256', getEnv().AUTH_OTP_SECRET).update(identifier).digest('hex');
  const redis = getRedisClient();
  if (!redis?.isReady) return null;
  try {
    const claimed = await redis.set(`auth:diagnostic:15m:${stage}:${accountKey}`, '1', { EX: 900, NX: true });
    return claimed ? accountKey : null;
  } catch {
    return null;
  }
}

/** A verified successful login resets the failure window. */
export async function clearLoginFailures(email: string, traceId: string): Promise<void> {
  const redis = requireRedis(traceId);
  try {
    await redis.del(`auth:login-failures:15m:${emailKey(email)}`);
  } catch {
    throw unavailable(traceId);
  }
}

export async function takeChallengeResendCooldown(challengeId: string, traceId: string): Promise<void> {
  const redis = requireRedis(traceId);
  const key = `auth:challenge-resend:60s:${challengeId}`;
  try {
    const acquired = await redis.set(key, '1', { EX: 60, NX: true });
    if (!acquired) throw limited(await redis.ttl(key), traceId);
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) throw error;
    throw unavailable(traceId);
  }
}

export async function isAuthRateLimiterReady(): Promise<boolean> {
  const redis = getRedisClient();
  if (!redis?.isReady) return false;
  try {
    return (await redis.ping()) === 'PONG';
  } catch {
    return false;
  }
}
