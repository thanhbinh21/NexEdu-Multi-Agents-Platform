import { redirect } from 'next/navigation';

export default function RetiredInstructorQaPage() {
  redirect('/support?topic=course-question');
}
