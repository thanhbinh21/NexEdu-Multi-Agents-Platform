import { CourseFaqEditor } from '@/components/instructor/course-authoring/course-faq-editor';

export default async function CourseFaqsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <CourseFaqEditor courseId={courseId} />;
}
