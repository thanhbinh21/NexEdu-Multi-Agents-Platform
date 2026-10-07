import StoreProvider from '@/lib/redux/StoreProvider';
import AuthSessionBootstrap from '@/components/auth/AuthSessionBootstrap';
import { ToastContainer } from '@/components/ui/toast';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NEXT Edu | Lộ trình học công nghệ',
  description: 'Chọn lộ trình học công nghệ theo chủ đề và mục tiêu. Xem phạm vi nội dung nền và các khóa học Creator.',
  openGraph: {
    title: 'NEXT Edu | Lộ trình học công nghệ',
    description: 'Chọn lộ trình học công nghệ theo chủ đề và mục tiêu. Xem phạm vi nội dung nền và các khóa học Creator.',
    siteName: 'NEXT Edu',
    locale: 'vi_VN',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="antialiased">
        <StoreProvider>
          <AuthSessionBootstrap />
          <ToastContainer />
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}
