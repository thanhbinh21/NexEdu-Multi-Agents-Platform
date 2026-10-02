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
        <p className="max-w-md text-center text-sm text-muted-foreground">
          Creator có thể học và đóng góp miễn phí; không cần bán Course. Biểu mẫu này tạo loại tài khoản Creator riêng. Nếu bạn đã có Learner account, hãy giữ tài khoản đó; lịch sử học và quyền truy cập hiện chưa chuyển sang tài khoản khác. Đừng tạo tài khoản thứ hai để thay thế. Luồng dùng cùng tài khoản đang được hoàn thiện.
        </p>
        <RegisterForm accountType="CREATOR" />
      </div>
    </main>
  );
}
