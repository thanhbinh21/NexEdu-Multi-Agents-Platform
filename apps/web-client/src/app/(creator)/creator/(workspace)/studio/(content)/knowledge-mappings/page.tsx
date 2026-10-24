import { getCreatorKnowledgeMappings } from '@/app/actions/knowledge/knowledge-resource-mapping';
import { getInstructorCoursesAction } from '@/app/actions/instructor';
import { getPublicKnowledgeGraph } from '@/app/actions/knowledge/knowledge-foundation';
import { CreatorKnowledgeMappingsWorkspace } from '@/components/knowledge-mapping/CreatorKnowledgeMappingsWorkspace';

export default async function CreatorKnowledgeMappingsPage() {
  const [courses, mappings, graph] = await Promise.all([
    getInstructorCoursesAction(),
    getCreatorKnowledgeMappings(),
    getPublicKnowledgeGraph(),
  ]);
  return <CreatorKnowledgeMappingsWorkspace coursesResult={courses} mappingsResult={mappings} graphResult={graph} />;
}
