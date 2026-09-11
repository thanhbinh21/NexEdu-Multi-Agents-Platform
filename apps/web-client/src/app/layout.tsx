import StoreProvider from '@/lib/redux/StoreProvider';
import AuthSessionBootstrap from '@/components/auth/AuthSessionBootstrap';
import { ToastContainer } from '@/components/ui/toast';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NexEdu - Nền tảng học tập trực tuyến',
  description: 'Nền tảng học tập trực tuyến theo mô hình microservices với trải nghiệm hiện đại.',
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
