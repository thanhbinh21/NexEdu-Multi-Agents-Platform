import crypto from 'node:crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { logger } from '@lms/logger';

interface JwtPayload {
  userId: string;
  email: string;
  role: string;
  type?: 'access' | 'refresh';
  sid?: string;
  exp?: number;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// Thoi gian het han mac dinh
const DEFAULT_ACCESS_EXPIRY = '15m';
const DEFAULT_REFRESH_EXPIRY = '7d';
const MAX_ACCESS_EXPIRY_SECONDS = 15 * 60;

function durationSeconds(value: string): number | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?\s*$/i.exec(value);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();
  const seconds = unit === 'ms' || !unit ? amount / 1_000
    : unit === 's' ? amount
      : unit === 'm' ? amount * 60
        : unit === 'h' ? amount * 60 * 60
          : amount * 24 * 60 * 60;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function accessExpirySeconds(requested?: string): number {
  const configured = durationSeconds(process.env.JWT_ACCESS_EXPIRY || DEFAULT_ACCESS_EXPIRY) ?? MAX_ACCESS_EXPIRY_SECONDS;
  const requestedSeconds = requested ? durationSeconds(requested) ?? configured : configured;
  return Math.max(1, Math.floor(Math.min(MAX_ACCESS_EXPIRY_SECONDS, configured, requestedSeconds)));
}

/** Tao access token - het han ngan, dung cho API request */
export function generateAccessToken(
  payload: JwtPayload,
  secret: string,
  expiresIn?: string,
): string {
  const options: SignOptions = {
    expiresIn: `${accessExpirySeconds(expiresIn)}s`,
    notBefore: 0,
    algorithm: 'HS256',
  };
  const token = jwt.sign({ ...payload, type: 'access' }, secret, options);
  logger.debug({ userId: payload.userId }, 'Access token da tao');
  return token;
}

/** Tao refresh token - het han dai, dung de lam moi access token */
export function generateRefreshToken(
  payload: JwtPayload,
  secret: string,
  expiresIn?: string,
): string {
  const options: SignOptions = {
    expiresIn: (expiresIn || process.env.JWT_REFRESH_EXPIRY || DEFAULT_REFRESH_EXPIRY) as SignOptions['expiresIn'],
    notBefore: 0,
    algorithm: 'HS256',
    // Them jwtid de moi refresh token la duy nhat, tranh xung dot unique khi tao nhanh
    jwtid: crypto.randomUUID(),
  };
  const token = jwt.sign({ ...payload, type: 'refresh' }, secret, options);
  logger.debug({ userId: payload.userId }, 'Refresh token da tao');
  return token;
}

/** Tao cap access + refresh token */
export function generateTokenPair(payload: JwtPayload, secret: string, refreshExpiresIn?: string, accessExpiresIn?: string): TokenPair {
  return {
    accessToken: generateAccessToken(payload, secret, accessExpiresIn),
    refreshToken: generateRefreshToken(payload, secret, refreshExpiresIn),
  };
}

/** Xac thuc token - tra ve payload hoac null neu khong hop le */
export function verifyToken(token: string, secret: string): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
    });
    return decoded as JwtPayload;
  } catch (err) {
    const errorName = err instanceof Error ? err.name : 'UnknownError';
    const errorMessage = err instanceof Error ? err.message : 'Unknown token verification error';

    // Loi JWT thong thuong (het han/sai chu ky) la expected path, tranh log stack qua on.
    if (
      errorName === 'TokenExpiredError'
      || errorName === 'JsonWebTokenError'
      || errorName === 'NotBeforeError'
    ) {
      logger.info({ errorName, errorMessage }, 'Token khong hop le hoac da het han');
      return null;
    }

    logger.warn({ err }, 'Xac thuc token that bai');
    return null;
  }
}
