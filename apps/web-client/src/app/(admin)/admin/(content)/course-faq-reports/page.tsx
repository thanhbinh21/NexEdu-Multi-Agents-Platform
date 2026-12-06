import { redirect } from 'next/navigation';

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>;

export default async function RetiredCourseFaqReportsPage({
  searchParams,
}: {
  searchParams?: SearchParamsInput;
}) {
  const resolved = searchParams ? await searchParams : {};
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(resolved)) {
    if (key === 'tab' || value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) next.append(key, entry);
    } else {
      next.set(key, value);
    }
  }
  next.set('tab', 'faq-reports');
  redirect(`/admin/support?${next.toString()}`);
}
