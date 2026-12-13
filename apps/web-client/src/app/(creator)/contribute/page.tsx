import BecomeInstructorForm from '@/components/instructor/applications/BecomeInstructorForm';
import Link from 'next/link';
import { CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';

const CONTRIBUTE_STEPS = [
  {
    step: '01',
    title: 'Gửi hồ sơ & minh chứng',
    description: 'Điền thông tin chuyên môn, liên kết bài dạy mẫu hoặc dự án thực tế cùng email nhận lời mời.',
  },
  {
    step: '02',
    title: 'Admin xét duyệt một lần',
    description: 'Đội ngũ quản trị kiểm tra tính xác thực của minh chứng chuyên môn và tài liệu bổ sung.',
  },
  {
    step: '03',
    title: 'Mở tài khoản Creator Studio',
    description: 'Nhận lời mời kích hoạt không gian biên soạn bài học và lộ trình riêng.',
  },
];

export default function CreatorApplicationPage() {
  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-[1360px] space-y-6">
        <nav aria-label="Điều hướng trang" className="text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-primary">Trang chủ</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-slate-800">Trở thành Creator</span>
        </nav>

        <PublicPageHeader
          eyebrow="Đóng góp kiến thức"
          title="Chia sẻ chuyên môn với người học"
          description="Nộp hồ sơ xét duyệt quyền Creator để xây dựng nội dung và lộ trình thực hành trên NexEdu."
        />

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
          {/* Left Sticky Guide Rail */}
          <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Hướng dẫn đăng ký Creator">
            <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileCheck2 className="size-4 text-primary" aria-hidden="true" />
                Quy trình xét duyệt
              </h2>
              <ol className="mt-4 space-y-4">
                {CONTRIBUTE_STEPS.map((item) => (
                  <li key={item.step} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/[0.08] font-mono text-[11px] font-semibold text-primary tabular-nums">
                      {item.step}
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="text-xs leading-relaxed text-slate-600">{item.description}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Bảo toàn tài khoản Learner
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Nếu đang dùng tài khoản Learner, bạn chỉ cần nhập một email khác chưa đăng ký NexEdu cho tài khoản Creator. Tài khoản Learner và toàn bộ lịch sử học hiện tại được giữ nguyên.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <h2 className="text-sm font-semibold text-slate-900">Chuẩn bị trước khi gửi</h2>
              <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Email chưa từng đăng ký trên NexEdu</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Tối thiểu 1 liên kết HTTPS công khai (bài dạy mẫu, dự án hoặc bài viết)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Tệp CV hoặc chứng chỉ định dạng PDF/DOCX (tùy chọn, lưu riêng tư)</span>
                </li>
              </ul>
            </div>
          </aside>

          {/* Right Form */}
          <div className="min-w-0">
            <BecomeInstructorForm />
          </div>
        </div>
      </div>
    </PublicPageShell>
  );
}
