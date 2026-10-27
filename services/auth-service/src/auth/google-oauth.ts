import {
  createHash,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify,
  type JsonWebKey,
} from 'node:crypto';

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const CLOCK_SKEW_SECONDS = 60;

type Fetcher = (input: string, init?: RequestInit) => Promise<{
  ok: boolean;
  json: () => Promise<unknown>;
  headers?: Pick<Headers, 'get'>;
}>;

type SigningKeyCache = { keys: GoogleJwk[]; expiresAt: number; lastMissRefresh: number; pending?: Promise<void> };
const signingKeyCaches = new WeakMap<Fetcher, SigningKeyCache>();

async function googleSigningKey(kid: string, fetcher: Fetcher): Promise<GoogleJwk> {
  let cache = signingKeyCaches.get(fetcher);
  if (!cache) {
    cache = { keys: [], expiresAt: 0, lastMissRefresh: 0 };
    signingKeyCaches.set(fetcher, cache);
  }
  const entry = cache;
  const load = async () => {
    if (!entry.pending) {
      entry.pending = (async () => {
        const response = await fetcher(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(5_000), redirect: 'error' });
        if (!response.ok) throw new Error('Google signing keys are unavailable');
        const body = await response.json() as { keys?: GoogleJwk[] };
        if (!body || !Array.isArray(body.keys) || body.keys.length > 20) throw new Error('Google signing keys are invalid');
        entry.keys = body.keys.filter(key => key && typeof key === 'object' && key.kty === 'RSA'
          && (key.alg === undefined || key.alg === 'RS256') && (key.use === undefined || key.use === 'sig'));
        const control = response.headers?.get('cache-control') || '';
        const maxAge = /\bmax-age\s*=\s*(\d+)/i.exec(control);
        const age = Number(response.headers?.get('age') || 0);
        const seconds = /\bno-(?:store|cache)\b/i.test(control) ? 0
          : Math.max(0, Math.min(Number(maxAge?.[1] || 0), 86400) - (Number.isFinite(age) ? Math.max(0, age) : 0));
        entry.expiresAt = Date.now() + seconds * 1000;
      })().finally(() => { entry.pending = undefined; });
    }
    await entry.pending;
  };
  const hadFreshKeys = entry.expiresAt > Date.now();
  if (!hadFreshKeys) await load();
  let key = entry.keys.find(key => key.kid === kid);
  if (!key && hadFreshKeys && Date.now() - entry.lastMissRefresh >= 30_000) {
    entry.lastMissRefresh = Date.now();
    await load();
    key = entry.keys.find(key => key.kid === kid);
  }
  if (!key) throw new Error('Google signing key was not found');
  return key;
}

export interface GoogleAuthorizationRequest {
  authorizationUrl: string;
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface GoogleIdentityClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

interface GoogleJwk {
  kty?: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

interface IdTokenPayload {
  iss?: unknown;
  aud?: unknown;
  azp?: unknown;
  exp?: unknown;
  iat?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  nonce?: unknown;
}

function base64urlJson(segment: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(Buffer.from(segment, 'base64url').toString('utf-8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new Error('Google ID token is malformed');
  }
}

function sha256Base64Url(value: string): string {
  return createHash('sha256').update(value).digest('base64url');
}

function equalSecret(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function hashOAuthSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function createGoogleAuthorizationRequest(input: {
  clientId: string;
  redirectUrl: string;
}): GoogleAuthorizationRequest {
  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(48).toString('base64url');
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.searchParams.set('client_id', input.clientId);
  url.searchParams.set('redirect_uri', input.redirectUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', sha256Base64Url(codeVerifier));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('prompt', 'select_account');

  return { authorizationUrl: url.toString(), state, nonce, codeVerifier };
}

export async function verifyGoogleIdToken(
  idToken: string,
  input: {
    clientId: string;
    expectedNonce?: string;
    expectedNonceHash?: string;
    now?: Date;
    fetcher?: Fetcher;
  },
): Promise<GoogleIdentityClaims> {
  const [encodedHeader, encodedPayload, encodedSignature, ...extra] = idToken.split('.');
  if (!encodedHeader || !encodedPayload || !encodedSignature || extra.length > 0) {
    throw new Error('Google ID token is malformed');
  }

  const header = base64urlJson(encodedHeader);
  const payload = base64urlJson(encodedPayload) as IdTokenPayload;
  const kid = asString(header.kid);
  if (header.alg !== 'RS256' || !kid) {
    throw new Error('Google ID token uses an unsupported signing key');
  }

  const jwk = await googleSigningKey(kid, input.fetcher ?? fetch);

  let signatureValid = false;
  try {
    const key = createPublicKey({ key: jwk as JsonWebKey, format: 'jwk' });
    signatureValid = verify(
      'RSA-SHA256',
      Buffer.from(`${encodedHeader}.${encodedPayload}`),
      key,
      Buffer.from(encodedSignature, 'base64url'),
    );
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    throw new Error('Google ID token signature is invalid');
  }

  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const issuer = asString(payload.iss);
  const audience = payload.aud;
  const validAudience = typeof audience === 'string'
    ? audience === input.clientId
    : Array.isArray(audience) && audience.includes(input.clientId);
  if (issuer !== 'https://accounts.google.com' && issuer !== 'accounts.google.com') {
    throw new Error('Google ID token issuer is invalid');
  }
  if (!validAudience || (Array.isArray(audience) && audience.length > 1 && payload.azp !== input.clientId)
    || (payload.azp !== undefined && payload.azp !== input.clientId)) {
    throw new Error('Google ID token audience is invalid');
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSeconds - CLOCK_SKEW_SECONDS) {
    throw new Error('Google ID token is expired');
  }
  if (typeof payload.iat !== 'number' || !Number.isFinite(payload.iat) || payload.iat > nowSeconds + CLOCK_SKEW_SECONDS) {
    throw new Error('Google ID token issued-at time is invalid');
  }

  const nonce = asString(payload.nonce);
  const nonceMatches = input.expectedNonce
    ? equalSecret(input.expectedNonce, nonce || '')
    : input.expectedNonceHash
      ? equalSecret(input.expectedNonceHash, hashOAuthSecret(nonce || ''))
      : false;
  if (!nonce || !nonceMatches) {
    throw new Error('Google ID token nonce mismatch');
  }

  const sub = asString(payload.sub);
  const email = asString(payload.email)?.toLowerCase();
  if (!sub || !email || payload.email_verified !== true) {
    throw new Error('Google account email is not verified');
  }

  return {
    sub,
    email,
    emailVerified: true,
    name: asString(payload.name),
    picture: asString(payload.picture),
  };
}
