import { redirect } from 'next/navigation';

type HelpPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HelpPage({ searchParams }: HelpPageProps) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
    else if (value !== undefined) query.set(key, value);
  }
  redirect(`/support${query.size ? `?${query.toString()}` : ''}`);
}
