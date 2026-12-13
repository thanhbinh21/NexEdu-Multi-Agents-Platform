import { PublicPageShell, PublicState } from '@/components/shared/public-page';

export default function CertificateDetailLoading() {
  return (
    <PublicPageShell withFooter={false} mainClassName="py-8 md:py-12">
      <div className="mx-auto w-full max-w-5xl">
        <PublicState variant="loading" title="Đang xác minh chứng chỉ..." />
      </div>
    </PublicPageShell>
  );
}
