import LoginForm from '@/components/auth/LoginForm';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { LoginShowcase } from '@/components/auth/AuthVisualShowcase';

export default function LoginPage() {
  return (
    <AuthPageLayout
      showcase={<LoginShowcase />}
      tagline="Tiếp tục lộ trình học tập của bạn"
      description="Đăng nhập để lưu tiến độ và trở lại đúng nơi bạn đã dừng lại."
      headerAction={{
        href: '/register',
        label: 'Đăng ký ngay',
        text: 'Chưa có tài khoản?',
      }}
    >
      <LoginForm />
    </AuthPageLayout>
  );
}
