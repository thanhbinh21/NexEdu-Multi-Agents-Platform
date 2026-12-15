import StoreProvider from '@/lib/redux/StoreProvider';
import { RoadmapDraftProvider } from '@/components/roadmap/learner/roadmap-draft-provider';
import AuthSessionBootstrap from '@/components/auth/AuthSessionBootstrap';
import { AiWorkspaceThemeProvider } from '@/components/research/ai-workspace-theme';
import { AuthToastContainer, ToastContainer } from '@/components/ui/toast';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NEXEDU | Lộ trình học công nghệ',
  description: 'Chọn lộ trình học công nghệ theo chủ đề và mục tiêu. Xem phạm vi nội dung nền và các khóa học Creator.',
  openGraph: {
    title: 'NEXEDU | Lộ trình học công nghệ',
    description: 'Chọn lộ trình học công nghệ theo chủ đề và mục tiêu. Xem phạm vi nội dung nền và các khóa học Creator.',
    siteName: 'NEXEDU',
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
          <AuthToastContainer />
          <AiWorkspaceThemeProvider>
            <RoadmapDraftProvider>{children}</RoadmapDraftProvider>
          </AiWorkspaceThemeProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
