import { PublicPageShell, PublicState } from '@/components/shared/public-page';
export default function LoadingRoadmap() {
  return <PublicPageShell publicPresentation="discovery"><PublicState variant="loading" title="Đang tải roadmap…" /></PublicPageShell>;
}
