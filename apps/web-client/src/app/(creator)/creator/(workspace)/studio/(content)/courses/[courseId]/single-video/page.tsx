import { SingleVideoCourseEditor } from '@/components/instructor/course-authoring/single-video-course-editor';

export default async function SingleVideoCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <SingleVideoCourseEditor courseId={courseId} />;
}
