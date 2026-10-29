import { redirect } from 'next/navigation';

export default function LegacyCourseCreateRedirect() {
  redirect('/creator/studio/contents/create');
}
