import { redirect } from 'next/navigation';

/**
 * Canonical Creator entry point. The physical /instructor tree remains a
 * compatibility surface while the domain vocabulary and user-facing entry
 * point move to Creator Studio.
 */
export default function CreatorEntryPage() {
  redirect('/instructor');
}
