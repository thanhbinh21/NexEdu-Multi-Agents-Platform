const LOCAL_DEMO_ORIGIN = 'http://localhost:3000';
const LOCAL_DEMO_ASSET_PREFIX = '/demo/clean-content/';

export function resolveCreatorPathAssetUrl(value: string | null | undefined): string | undefined {
  const src = value?.trim();
  if (!src) return undefined;

  try {
    const url = new URL(src);
    if (url.origin !== LOCAL_DEMO_ORIGIN || url.username || url.password || !url.pathname.startsWith(LOCAL_DEMO_ASSET_PREFIX)) {
      return src;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return src;
  }
}
