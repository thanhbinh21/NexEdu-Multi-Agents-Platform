import BecomeInstructorForm from '@/components/instructor/BecomeInstructorForm';

export default function CreatorApplicationPage() {
  return (
    <main className="glass-page min-h-screen px-4 py-12 text-foreground">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Creator application</p>
          <h1 className="text-4xl font-bold tracking-tight">Chia sẻ kiến thức có giá trị</h1>
          <p className="text-muted-foreground">Gửi proof-of-work, kinh nghiệm và chủ đề bạn muốn xây dựng. Admin chỉ duyệt hồ sơ Creator lần đầu; nội dung sau đó được publish qua validation của hệ thống.</p>
        </div>
        <BecomeInstructorForm />
      </div>
    </main>
  );
}
