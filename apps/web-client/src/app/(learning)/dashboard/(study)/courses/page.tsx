import { redirect } from 'next/navigation';

export default function LegacyOwnedCoursesPage() {
  redirect('/dashboard/creator-paths');
}
