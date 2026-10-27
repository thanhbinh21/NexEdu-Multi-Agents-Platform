'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { TechSkillBackdrop } from './TechSkillBackdrop';

export function AuthPageLayout({
  children,
  showcase,
  tagline,
  description,
  headerAction,
}: {
  children: ReactNode;
  showcase?: ReactNode;
  tagline?: string;
  description?: string;
  headerAction?: { href: string; label: string; text: string };
}) {
  return (
    <div className="glass-page relative flex min-h-[100dvh] flex-col justify-between overflow-x-hidden text-foreground">
      {/* Animated Tech-Skill Backdrop: Skill Orbit Circular Rails */}
      <TechSkillBackdrop />

      {/* Top Header */}
      <header className="relative z-20 flex w-full items-center justify-between px-4 py-2.5 sm:px-8 lg:px-12">
        <Link
          href="/"
          aria-label="NexEdu, về trang chủ"
          className="group inline-flex items-center gap-2.5 rounded-xl transition-all hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {/* Logo with transparent background and subtle glass glow */}
          <div className="flex size-9 items-center justify-center rounded-xl bg-blue-500/10 p-1 border border-blue-200/40 backdrop-blur-xs transition-transform group-hover:scale-105">
            <Image
              src="/nexedu-logo.svg"
              alt=""
              width={32}
              height={32}
              priority
              className="size-8 shrink-0 object-contain drop-shadow-xs"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-black tracking-tight text-slate-900 leading-none">NEXEDU</span>
            <span className="text-[9.5px] font-bold uppercase tracking-widest text-blue-700 mt-0.5">Lộ trình công nghệ</span>
          </div>
        </Link>

        {headerAction && (
          <div className="flex items-center gap-1.5 text-xs sm:text-sm">
            <span className="hidden text-slate-600 sm:inline">{headerAction.text}</span>
            <Link
              href={headerAction.href}
              className="rounded-lg px-2.5 py-1 font-semibold text-blue-700 hover:text-blue-800 hover:bg-white/40 transition-colors underline-offset-4"
            >
              {headerAction.label}
            </Link>
          </div>
        )}
      </header>

      {/* Main Grid Container — balanced 1000px max width leaving 140px orbital corridors on flanks */}
      <main className="relative z-10 mx-auto my-auto grid w-full max-w-[1000px] flex-1 grid-cols-1 items-center gap-6 px-4 py-1.5 sm:px-6 sm:py-2 lg:grid-cols-12 lg:gap-8 xl:px-0">
        {/* Left Visual Column */}
        <aside className="hidden flex-col justify-center lg:col-span-6 xl:col-span-7 lg:flex">
          {showcase || (
            <div className="space-y-3 max-w-lg">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/70 px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm backdrop-blur-md">
                Học theo lộ trình
              </span>
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl text-balance">
                {tagline || 'Làm chủ công nghệ qua dự án thực tế'}
              </h2>
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                {description || 'Lưu tiến độ và đồng hành cùng cộng đồng kỹ sư công nghệ NexEdu.'}
              </p>
            </div>
          )}
        </aside>

        {/* Right Form Card Column */}
        <section className="flex w-full items-center justify-center lg:col-span-6 xl:col-span-5">
          <div className="w-full max-w-[400px]">
            {children}
          </div>
        </section>
      </main>

      {/* Bottom Footer */}
      <footer className="relative z-10 flex flex-col items-center justify-between gap-1.5 px-4 py-2 text-center text-[11px] text-slate-500 sm:flex-row sm:px-8 lg:px-12">
        <p>© 2026 NexEdu. Nền tảng học công nghệ theo lộ trình chuẩn hóa.</p>
        <div className="flex items-center gap-3.5 text-slate-500">
          <Link href="/terms" className="hover:text-slate-800 transition-colors">Điều khoản</Link>
          <span>•</span>
          <Link href="/privacy" className="hover:text-slate-800 transition-colors">Bảo mật</Link>
          <span>•</span>
          <Link href="/help" className="hover:text-slate-800 transition-colors">Trợ giúp</Link>
        </div>
      </footer>
    </div>
  );
}
