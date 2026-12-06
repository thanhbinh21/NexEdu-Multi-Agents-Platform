import { redirect } from 'next/navigation';

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>;

const TAB_MAP: Record<string, string> = {
  qa: 'moderation',
  moderation: 'moderation',
  faq: 'faq-reports',
  'faq-reports': 'faq-reports',
  reviews: 'reviews',
};

export default async function ConsolidatedAdminModerationPage({
  searchParams,
}: {
  searchParams?: SearchParamsInput;
}) {
  const resolved = searchParams ? await searchParams : {};
  const rawTab = typeof resolved.tab === 'string' ? resolved.tab : Array.isArray(resolved.tab) ? resolved.tab[0] : undefined;
  const mappedTab = (rawTab && TAB_MAP[rawTab]) || 'moderation';
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(resolved)) {
    if (key === 'tab' || value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) next.append(key, entry);
    } else {
      next.set(key, value);
    }
  }
  next.set('tab', mappedTab);
  redirect(`/admin/support?${next.toString()}`);
}
