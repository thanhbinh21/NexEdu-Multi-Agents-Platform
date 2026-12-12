import { CreatorContentEditor } from '@/components/instructor/course-authoring/creator-content-editor';

export default async function CreatorContentEditorPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <CreatorContentEditor key={courseId} courseId={courseId} />;
}
