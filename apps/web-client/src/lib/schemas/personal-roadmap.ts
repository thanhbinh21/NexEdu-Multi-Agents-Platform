import { z } from 'zod';

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || /[\u0000-\u0020\u007f]/.test(value)) return false;
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) return false;
    if (hostname === '::1' || hostname === '::' || hostname.startsWith('fc') || hostname.startsWith('fd') || /^fe[89ab]/.test(hostname)) return false;
    const ipv4 = hostname.split('.').map(Number);
    if (ipv4.length === 4 && ipv4.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
      const [first, second] = ipv4;
      if (first === 0 || first === 10 || first === 127 || first >= 224 || first === 169 && second === 254 || first === 172 && second >= 16 && second <= 31 || first === 192 && second === 168) return false;
    }
    return hostname.length > 0;
  } catch { return false; }
}

export const personalExternalUrlSchema = z.string().trim().max(2048).refine(isPublicHttpsUrl, 'Nhập một liên kết HTTPS công khai an toàn.');

export const personalPrivateItemFormSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000),
  url: z.union([z.literal(''), personalExternalUrlSchema]).optional(),
});
