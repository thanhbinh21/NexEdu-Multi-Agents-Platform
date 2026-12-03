import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';
const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv } = require('../lib/development-identities.cjs');

export async function seedRuntime(owners = ['auth', 'course']) {
  loadDevelopmentIdentityEnv();
  assert(!process.env.NODE_ENV || process.env.NODE_ENV === 'development', 'Development target required.');
  process.env.NODE_ENV = 'development';
  const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
  const web = new URL(process.env.E2E_BASE_URL || 'http://localhost:3000');
  for (const url of [gateway, web]) assert(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && !url.username && !url.password, 'Loopback Development runtime required.');
  const password = process.env.NEXEDU_DEMO_PASSWORD || process.env.E2E_PASSWORD;
  assert(password?.length >= 12, 'Configure the existing Development password in local ENV.');
  const targets = await resolveAndVerifyDevelopmentTargets(owners);
  const sessions = new Map();
  async function api(token, endpoint, method = 'GET', body) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(new URL(endpoint, gateway), { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60000) });
      if (response.status === 429 && attempt < 4) { await new Promise(resolve => setTimeout(resolve, Math.min(59, Math.max(1, Number(response.headers.get('retry-after') || response.headers.get('ratelimit-reset')) || 20)) * 1000)); continue; }
      const envelope = await response.json();
      if (!response.ok || !envelope.success) {
        const error = new Error(`Owner command ${method} ${new URL(endpoint, gateway).pathname} failed (${response.status}); no publication bypass attempted.`);
        error.status = response.status;
        throw error;
      }
      return envelope.data;
    }
  }
  async function login(email, expectedRole, expectedId) {
    if (!sessions.has(email)) {
      const data = await api(undefined, '/auth/login', 'POST', { email, password });
      assert(data.user?.role === expectedRole && (!expectedId || data.user.id === expectedId), 'Development session owner mismatch.');
      sessions.set(email, data.accessToken);
    }
    return sessions.get(email);
  }
  return { gateway, web, password, targets, api, login };
}
