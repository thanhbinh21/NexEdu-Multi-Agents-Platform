import { redirect } from 'next/navigation';

export default function LegacySkillCreateRedirect() {
  redirect('/creator/studio/contents/create');
}
