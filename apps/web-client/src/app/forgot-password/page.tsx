'use client';

import React, { useState } from 'react';
import { SharedNavbar } from '@/components/shared/shared-navbar';
import { SharedFooter } from '@/components/shared/shared-footer';
import { requestPasswordResetAction } from '@/app/actions/auth';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setLoading(true);
    setError('');
    try {
      const res = await requestPasswordResetAction(email);
      if (res.success) {
        setSubmitted(true);
        setMessage(res.message);
      } else {
        setError(res.message || 'Không thể gửi yêu cầu, vui lòng thử lại sau.');
      }
    } catch {
      setError('Có lỗi xảy ra, vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-page min-h-screen">
      <SharedNavbar />
      <main className="mx-auto w-full max-w-md px-4 py-16 md:px-6">
        <h1 className="text-2xl font-bold mb-2">Quên mật khẩu</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Nhập email của bạn để nhận hướng dẫn và liên kết đặt lại mật khẩu an toàn.
        </p>

        {submitted ? (
          <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
            <p className="text-foreground">{message}</p>
            <a
              href="/login"
              className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-xl bg-primary font-medium text-white shadow-lg shadow-primary/20 hover:opacity-90"
            >
              Quay lại đăng nhập
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
            <div>
              <label htmlFor="email" className="block text-sm font-medium mb-1">
                Địa chỉ Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-primary font-bold text-white shadow-lg shadow-primary/20 transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu đặt lại mật khẩu'}
            </button>
            <p className="text-center text-sm text-muted-foreground">
              <a href="/login" className="text-primary font-semibold hover:underline">
                Quay lại đăng nhập
              </a>
            </p>
          </form>
        )}
      </main>
      <SharedFooter />
    </div>
  );
}
