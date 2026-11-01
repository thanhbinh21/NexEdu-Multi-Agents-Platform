import { redirect } from 'next/navigation';

/** Compatibility entry to the full Creator application route. */
export default function BecomeInstructorPage() {
  redirect('/contribute');
}
