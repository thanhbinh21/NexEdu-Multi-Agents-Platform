import RegisterForm from '@/components/auth/RegisterForm';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { RegisterShowcase, CreatorShowcase } from '@/components/auth/AuthVisualShowcase';

export default function RegisterPageLayout({ accountType = 'LEARNER' }: { accountType?: 'LEARNER' | 'CREATOR' }) {
  const isCreator = accountType === 'CREATOR';
  return (
    <AuthPageLayout
      showcase={isCreator ? <CreatorShowcase /> : <RegisterShowcase />}
      tagline={isCreator ? 'Chia sẻ kiến thức cùng cộng đồng' : 'Bắt đầu hành trình làm chủ công nghệ'}
      description={isCreator
        ? 'Tạo tài khoản Creator riêng, xác minh email và gửi hồ sơ để được xét quyền đóng góp.'
        : 'Tạo tài khoản để lưu lộ trình và theo dõi tiến độ học tập.'}
      headerAction={{
        href: '/login',
        label: 'Đăng nhập',
        text: 'Đã có tài khoản?',
      }}
    >
      <RegisterForm accountType={accountType} />
    </AuthPageLayout>
  );
}
