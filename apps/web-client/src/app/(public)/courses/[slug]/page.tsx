import { redirect } from 'next/navigation';
import { parseCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';

/** Old product links return to Creator Paths; learning and payment records remain intact. */
export default async function LegacyCourseDetailPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  redirect(typeof returnTo === 'string' && parseCreatorPathReturnContext(returnTo)
    ? returnTo
    : '/creator-paths');
}
