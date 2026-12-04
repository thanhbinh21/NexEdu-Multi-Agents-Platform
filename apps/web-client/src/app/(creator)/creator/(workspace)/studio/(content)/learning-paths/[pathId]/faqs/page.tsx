import { CreatorPathFaqEditor } from '@/components/creator-path/creator-path-faq-editor';

export default async function CreatorPathFaqsPage({ params, searchParams }: {
  params: Promise<{ pathId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { pathId } = await params;
  const query = await searchParams;
  const read = (key: string) => typeof query[key] === 'string' ? query[key] as string : '';
  const creatorPathRevision = Number(read('creatorPathRevision'));
  const question = read('question').slice(0, 2000);
  const sourceQuestionId = read('sourceQuestionId');
  const sourceAnswerId = read('sourceAnswerId');
  const initialDraft = Number.isSafeInteger(creatorPathRevision) && creatorPathRevision > 0 && question && sourceQuestionId && sourceAnswerId
    ? { creatorPathRevision, question, sourceQuestionId, sourceAnswerId } : undefined;
  return <CreatorPathFaqEditor pathId={pathId} initialDraft={initialDraft} />;
}
