import { redirect } from 'next/navigation';

export default function RetiredCommunityPage() {
  redirect('/support?topic=community');
}
