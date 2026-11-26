export function getUnsavedNavigationTarget(
  href: string,
  target: string,
  download: boolean,
  currentHref: string,
): string | null {
  if (!href || download || (target && target.toLowerCase() !== '_self')) return null;

  try {
    const targetUrl = new URL(href, currentHref);
    const currentUrl = new URL(currentHref);
    if (targetUrl.origin !== currentUrl.origin || targetUrl.pathname.startsWith('//')) return null;
    const targetPath = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
    return targetUrl.pathname === currentUrl.pathname && targetUrl.search === currentUrl.search ? null : targetPath;
  } catch {
    return null;
  }
}

export function guardUnsavedNavigation(onNavigate: (target: string) => void): () => void {
  const guard = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!anchor) return;
    const target = getUnsavedNavigationTarget(anchor.href, anchor.target, anchor.hasAttribute('download'), window.location.href);
    if (!target) return;
    event.preventDefault();
    onNavigate(target);
  };

  document.addEventListener('click', guard, true);
  return () => document.removeEventListener('click', guard, true);
}
