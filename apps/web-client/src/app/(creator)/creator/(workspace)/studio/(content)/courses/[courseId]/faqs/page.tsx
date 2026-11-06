import { CourseFaqEditor } from '@/components/instructor/course-authoring/course-faq-editor';

export default async function CourseFaqsPage({ params, searchParams }: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { courseId } = await params;
  const query = await searchParams;
  const read = (key: string) => typeof query[key] === 'string' ? query[key] as string : '';
  const courseVersionId = read('courseVersionId');
  const question = read('question').slice(0, 2000);
  const sourceQuestionId = read('sourceQuestionId');
  const sourceAnswerId = read('sourceAnswerId');
  const initialDraft = courseVersionId && question
    ? { courseVersionId, question, ...(sourceQuestionId && sourceAnswerId ? { sourceQuestionId, sourceAnswerId } : {}) }
    : undefined;
  return <CourseFaqEditor courseId={courseId} initialDraft={initialDraft} />;
}
