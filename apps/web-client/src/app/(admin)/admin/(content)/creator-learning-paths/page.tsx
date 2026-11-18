import { redirect } from 'next/navigation';

export default function AdminCreatorLearningPathsPage() {
  redirect('/admin/courses?tab=creatorPaths');
}
