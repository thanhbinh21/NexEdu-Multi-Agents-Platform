import { redirect } from 'next/navigation';

/**
 * Canonical Creator entry point. Approved Creators continue into the guarded
 * Creator Studio workspace.
 */
export default function CreatorEntryPage() {
  redirect('/creator/studio');
}
