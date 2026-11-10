import { createHash } from 'node:crypto';

const TRACKING_QUERY_PARAMS = new Set([
  'ref',
  'source',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'spm',
  '_hsenc',
  '_hsmi',
]);

export function cleanCanonicalUrl(rawUrl: string, baseUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';

    // Force HTTPS when valid
    parsed.protocol = 'https:';
    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.hash = ''; // Remove fragment

    // Strip tracking query params
    const keysToRemove: string[] = [];
    parsed.searchParams.forEach((_, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
        keysToRemove.push(key);
      }
    });
    for (const key of keysToRemove) {
      parsed.searchParams.delete(key);
    }

    // Normalize trailing slash (remove if path has more than '/')
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }

    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

export function computeContentHash(canonicalUrl: string, title: string, summary: string): string {
  const normalized = [
    canonicalUrl.trim().toLowerCase(),
    title.trim().replace(/\s+/g, ' ').toLowerCase(),
    summary.trim().replace(/\s+/g, ' ').toLowerCase(),
  ].join('|');
  return createHash('sha256').update(normalized).digest('hex');
}

export function generateExternalKey(prefix: string, identifier: string): string {
  const cleanId = identifier
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.:/-]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${prefix}:${cleanId}`;
}
