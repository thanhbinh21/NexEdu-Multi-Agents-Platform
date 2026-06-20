import StoreProvider from '@/lib/redux/StoreProvider';
import AuthSessionBootstrap from '@/components/auth/AuthSessionBootstrap';
import { ToastContainer } from '@/components/ui/toast';
import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Geist_Mono } from 'next/font/google';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  variable: '--font-be-vietnam-pro',
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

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
      <body className={`${beVietnamPro.variable} ${geistMono.variable} antialiased`}>
        <StoreProvider>
          <AuthSessionBootstrap />
          <ToastContainer />
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}
