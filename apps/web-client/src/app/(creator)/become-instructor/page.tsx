import { redirect } from 'next/navigation';

/** Compatibility entry. Creator registration is now a separate account flow. */
export default function BecomeInstructorPage() {
  redirect('/creator/request-access');
}
