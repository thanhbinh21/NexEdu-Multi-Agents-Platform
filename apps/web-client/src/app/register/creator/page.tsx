import Image from 'next/image';
import Link from 'next/link';
import RegisterForm from '@/components/auth/RegisterForm';

export default function CreatorRegisterPage() {
  return (
    <main className="glass-page min-h-screen px-4 py-12 text-foreground">
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-8">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/nexedu-logo.svg" alt="NexEdu" width={48} height={48} priority />
          <span className="text-2xl font-bold">NexEdu Creator</span>
        </Link>
        <RegisterForm accountType="CREATOR" />
        <p className="max-w-md text-center text-sm text-muted-foreground">
          Sau khi đăng ký, bạn có thể chuẩn bị draft. NexEdu chỉ mở publish sau khi Admin duyệt hồ sơ Creator lần đầu.
        </p>
      </div>
    </main>
  );
}
