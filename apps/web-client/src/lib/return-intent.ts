import { withNestedReturnIntent } from '@lms/types';

export {
  normalizeReturnIntent,
  loginDestination,
  withReturnIntent,
} from '@lms/types';
export { withNestedReturnIntent };

/** Attach a validated return route to Creator links without losing their resource query or safe focus anchor. */
export function withCreatorResourceReturnIntent(href: string | undefined, returnTo: string): string | null {
  if (!href) return null;
  const hashIndex = href.indexOf('#');
  const destination = withNestedReturnIntent(hashIndex >= 0 ? href.slice(0, hashIndex) : href, returnTo);
  if (destination === '/') return null;
  if (hashIndex < 0) return destination;

  try {
    const anchor = decodeURIComponent(href.slice(hashIndex + 1));
    const prefix = 'creator-resource-';
    const resourceKey = anchor.startsWith(prefix) ? anchor.slice(prefix.length) : '';
    return resourceKey.trim() === resourceKey && resourceKey.length > 0 && resourceKey.length <= 120
      ? `${destination}#${prefix}${encodeURIComponent(resourceKey)}`
      : destination;
  } catch {
    return destination;
  }
}

export const AUTH_RETURN_INTENT_STORAGE_KEY = 'nexedu.auth.return-intent.v1';
export const AUTH_SIGNUP_ORIGIN_STORAGE_KEY = 'nexedu.auth.signup-origin.v1';
export const AUTH_SIGNUP_DRAFT_STORAGE_KEY = 'nexedu.auth.signup-draft.v1';
