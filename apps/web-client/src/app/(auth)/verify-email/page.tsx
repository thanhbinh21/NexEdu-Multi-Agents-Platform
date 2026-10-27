import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { EmailVerificationForm } from '@/components/auth/EmailVerificationForm';
import { RecoveryShowcase } from '@/components/auth/AuthVisualShowcase';

export default function VerifyEmailPage() {
  return (
    <AuthPageLayout
      showcase={<RecoveryShowcase />}
      tagline="Một bước nữa để hoàn tất"
      description="Xác minh email giúp bảo vệ tài khoản và kích hoạt đầy đủ lộ trình học tập của bạn."
      headerAction={{
        href: '/login',
        label: 'Đăng nhập',
        text: 'Đã có tài khoản?',
      }}
    >
      <EmailVerificationForm />
    </AuthPageLayout>
  );
}
