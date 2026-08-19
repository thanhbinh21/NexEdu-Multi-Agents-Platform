import { redirect } from 'next/navigation';

export default function RetiredQuestionPage() {
  redirect('/support?topic=course-question');
}
