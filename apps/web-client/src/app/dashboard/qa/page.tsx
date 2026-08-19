import { redirect } from 'next/navigation';

export default function RetiredQaPage() {
  redirect('/support?topic=course-question');
}
