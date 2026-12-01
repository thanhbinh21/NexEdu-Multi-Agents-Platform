export function shouldWarnCreatorNavigation(isDirty: boolean, currentHref: string, destinationHref: string) {
  if (!isDirty) return false;
  try {
    const current = new URL(currentHref);
    const destination = new URL(destinationHref, current);
    return destination.origin === current.origin
      && (destination.pathname !== current.pathname || destination.search !== current.search);
  } catch {
    return false;
  }
}
