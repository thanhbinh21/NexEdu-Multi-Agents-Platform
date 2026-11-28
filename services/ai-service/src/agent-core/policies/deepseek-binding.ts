import { createHash } from 'node:crypto';
import { validatePublicHttpsUrl } from '@lms/nestjs-common';

type Env = Record<string, string | undefined>;
export type DeepSeekBinding = {
  logicalModelId: 'deepseek-v4-flash'; apiKey: string; model: string; baseUrl: string; endpoint: string;
  gatewayId: string; accountAlias: string; legacy: boolean;
};

/** Decode deprecated deployment keys here only; business routing uses logical model identity. */
export function loadDeepSeekBinding(env: Env = process.env): DeepSeekBinding | undefined {
  const canonical = [env.DEEPSEEK_API_KEY, env.DEEPSEEK_BASE_URL, env.DEEPSEEK_MODEL].map(value => value?.trim());
  const old = [env.VIBI_API_KEY, env.VIBI_BASE_URL, env.VIBI_MODEL].map(value => value?.trim());
  const hasCanonical = canonical.some(value => value !== undefined);
  const hasOld = old.some(value => value !== undefined);
  const tuple = hasCanonical ? canonical : old;
  if (tuple.some(value => !value) || hasCanonical && hasOld && old.some((value, index) => value !== canonical[index])) return undefined;
  const [apiKey, rawBase, model] = tuple as [string, string, string];
  if (model.length > 160 || /[\s\u0000-\u001f]/u.test(model)) return undefined;
  let base: URL;
  try {
    base = validatePublicHttpsUrl(rawBase);
    if (new URL(rawBase).hash || base.search) return undefined;
  } catch { return undefined; }
  const baseUrl = base.toString().replace(/\/+$/u, '');
  if (baseUrl.endsWith('/chat/completions')) return undefined;
  const accountAlias = env.DEEPSEEK_ACCOUNT_ALIAS?.trim() || 'nexedu-deepseek';
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/u.test(accountAlias)) return undefined;
  const gatewayId = `deepseek-${createHash('sha256').update(baseUrl).digest('hex').slice(0, 16)}`;
  return { logicalModelId: 'deepseek-v4-flash', apiKey, model, baseUrl, endpoint: `${baseUrl}/chat/completions`, gatewayId,
    accountAlias, legacy: !hasCanonical };
}
