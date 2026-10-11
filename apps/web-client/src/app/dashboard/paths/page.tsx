import { redirect } from 'next/navigation';
import { normalizeReturnIntent } from '@/lib/return-intent';

export default async function MyLearningPathsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const incoming = await searchParams;
  const params = new URLSearchParams();
  for (const key of ['mode', 'topic', 'role', 'focus', 'catalogVersion', 'focusModuleKey']) {
    const value = incoming[key];
    if (typeof value === 'string') params.set(key, value);
  }
  const returnTo = typeof incoming.returnTo === 'string' ? normalizeReturnIntent(incoming.returnTo) : null;
  if (returnTo) params.set('returnTo', returnTo);
  const query = params.toString();
  redirect(`/learning-packs${query ? `?${query}` : ''}`);
}
