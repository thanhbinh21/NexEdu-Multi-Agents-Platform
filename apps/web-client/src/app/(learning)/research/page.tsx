import { z } from 'zod';
import { DeepResearchWorkspace } from '@/components/research/deep-research-workspace';

const uuidSchema = z.string().uuid();

export default async function DeepResearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTask = typeof params.task === 'string' ? params.task : undefined;
  const parsed = rawTask ? uuidSchema.safeParse(rawTask) : null;
  const initialTaskId = parsed?.success ? parsed.data : null;

  return <DeepResearchWorkspace initialTaskId={initialTaskId} />;
}
