export function normalizeSupportSourceRoute(value: string | null | undefined): string | undefined {
  if (!value || value.length > 2048 || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return undefined;
  try {
    const parsed = new URL(value, 'https://nexedu.invalid');
    if (parsed.origin !== 'https://nexedu.invalid' || parsed.hash || parsed.pathname.includes('%') || parsed.pathname.includes('..')) return undefined;
    if (!/^\/(dashboard|learn|courses|qa|support|profile|settings)(?:\/[A-Za-z0-9_-]+)*$/.test(parsed.pathname)) return undefined;
    return parsed.pathname.length <= 200 ? parsed.pathname : undefined;
  } catch {
    return undefined;
  }
}
