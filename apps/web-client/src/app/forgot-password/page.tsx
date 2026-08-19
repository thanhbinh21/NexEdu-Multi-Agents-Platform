'use client';

import { SharedNavbar } from '@/components/shared/shared-navbar';
import { SharedFooter } from '@/components/shared/shared-footer';

export default function ForgotPasswordPage() {
  return (
    <div className="glass-page min-h-screen">
      <SharedNavbar />
      <main className="mx-auto w-full max-w-md px-4 py-16 md:px-6">
        <h1 className="text-2xl font-bold mb-2">Quên mật khẩu</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Chức năng tự đặt lại mật khẩu chưa được cung cấp trong phiên bản này. Vui lòng liên hệ hỗ trợ để được trợ giúp.
        </p>
        <div className="space-y-4">
          <a href="/support" className="flex h-12 w-full items-center justify-center rounded-xl bg-primary font-bold text-white shadow-lg shadow-primary/20 transition-opacity hover:opacity-90">
            Liên hệ hỗ trợ
          </a>
          <p className="text-center text-sm text-muted-foreground">
            <a href="/login" className="text-primary font-semibold hover:underline"> Quay lai dang nhap</a>
          </p>
        </div>
      </main>
      <SharedFooter />
    </div>
  );
}
