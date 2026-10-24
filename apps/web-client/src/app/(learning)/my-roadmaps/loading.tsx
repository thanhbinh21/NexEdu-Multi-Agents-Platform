import { PublicPageShell, PublicState } from '@/components/shared/public-page';

export default function MyRoadmapsLoading() {
  return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang tải lộ trình của bạn" /></PublicPageShell>;
}
