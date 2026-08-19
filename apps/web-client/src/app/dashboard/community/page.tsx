import { redirect } from 'next/navigation';

export default function CommunityPage() {
  redirect('/support?topic=community');
}
