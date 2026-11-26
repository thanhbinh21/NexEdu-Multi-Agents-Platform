'use client';

import {
  Award,
  CheckCircle2,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { TechIcon } from '@/components/ui/tech-icon';

export function LoginShowcase() {
  return (
    <div className="flex w-full flex-col gap-4 text-foreground">
      {/* Eyebrow badge */}
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/75 px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm backdrop-blur-md">
          <Sparkles className="size-3.5 text-blue-600" aria-hidden="true" />
          Tiếp tục lộ trình học tập
        </span>
      </div>

      {/* Hero statement */}
      <div className="space-y-1.5">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Chào mừng trở lại với <span className="bg-gradient-to-r from-blue-700 to-indigo-600 bg-clip-text text-transparent">NexEdu</span>
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Mỗi bài học là một bước tiến trên lộ trình nghề nghiệp. Đăng nhập để tiếp tục bài tập thực hành và bảo lưu tiến độ.
        </p>
      </div>

      {/* Main Glass Visual Card: Active Roadmap in Progress */}
      <div className="relative overflow-hidden rounded-2xl border border-white/80 bg-white/65 p-4 shadow-[0_12px_40px_rgba(29,78,216,0.1)] backdrop-blur-xl sm:p-5">
        <div className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full bg-blue-400/15 blur-2xl" />

        {/* Header of Roadmap Card */}
        <div className="flex items-start justify-between gap-3 border-b border-blue-100/60 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Lộ trình đang học</span>
            </div>
            <p className="text-sm font-bold text-slate-900 sm:text-base">Full-Stack Web Architecture 2026</p>
          </div>
          <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200/60">
            68% Hoàn thành
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-3 space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-slate-600">
            <span>Tiến độ kỹ năng</span>
            <span>14 / 20 Kỹ năng đã đạt</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-100/70">
            <div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600" style={{ width: '68%' }} />
          </div>
        </div>

        {/* Milestone Timeline with Authentic Tech Brand Icons */}
        <div className="mt-3.5 space-y-2">
          {/* Milestone 1: Done with Next.js icon */}
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-100/90 bg-emerald-50/60 p-2">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs border border-emerald-200/60">
              <TechIcon technology="nextjs" className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-slate-900 truncate">Next.js 16 App Router & Server Actions</p>
                <CheckCircle2 className="size-3 shrink-0 text-emerald-600" aria-hidden="true" />
              </div>
              <p className="text-[10.5px] text-slate-600 truncate">Đã hoàn thành 10/10 bài học và dự án kiểm chứng</p>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700 shrink-0">Đã đạt</span>
          </div>

          {/* Milestone 2: Active with Kafka icon */}
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-white/95 p-2 shadow-xs">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-blue-50 shadow-2xs border border-blue-200/80 animate-pulse">
              <TechIcon technology="apache-kafka" className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-blue-900 truncate">Event-Driven Architecture với Kafka</p>
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-blue-400 opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-blue-600" />
                </span>
              </div>
              <p className="text-[10.5px] text-slate-600 truncate">Bài 8: Idempotent Consumer & Outbox Pattern</p>
            </div>
            <span className="rounded-md bg-blue-100/90 px-1.5 py-0.5 text-[9.5px] font-bold text-blue-800 shrink-0">
              Đang học
            </span>
          </div>

          {/* Milestone 3: Next with Redis icon */}
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2 opacity-85">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs border border-slate-200/60">
              <TechIcon technology="redis" className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-slate-700 truncate">Distributed Caching với Redis & PostgreSQL</p>
                <Lock className="size-2.5 text-slate-400 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-[10.5px] text-slate-500 truncate">Mở khóa sau bài kiểm tra kiến trúc Microservices</p>
            </div>
            <span className="text-[10px] text-slate-400 shrink-0">Kế tiếp</span>
          </div>
        </div>
      </div>

      {/* Learning Stats Row */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/80 bg-white/60 p-2.5 shadow-xs backdrop-blur-md">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
            <Flame className="size-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Học theo nhịp riêng</p>
            <p className="text-[10.5px] text-slate-600">Không ép lịch trình</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-white/80 bg-white/60 p-2.5 shadow-xs backdrop-blur-md">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
            <Award className="size-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">32 giờ thực hành</p>
            <p className="text-[10.5px] text-slate-600">Trên hệ thống thật</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterShowcase() {
  return (
    <div className="flex w-full flex-col gap-3.5 text-foreground">
      {/* Eyebrow badge */}
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/75 px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm backdrop-blur-md">
          <Compass className="size-3.5 text-blue-600" aria-hidden="true" />
          Lộ trình công nghệ chuẩn hóa
        </span>
      </div>

      {/* Hero statement */}
      <div className="space-y-1">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl leading-tight">
          Khởi đầu sự nghiệp cùng <span className="bg-gradient-to-r from-blue-700 to-indigo-600 bg-clip-text text-transparent">NexEdu</span>
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Chuẩn hóa kỹ năng theo lộ trình thực tế, thực hành trên hệ thống microservices thật từ nền tảng đến năng lực chuyên sâu.
        </p>
      </div>

      {/* Consolidated High-Impact Roadmap Card */}
      <div className="relative overflow-hidden rounded-2xl border border-white/80 bg-white/65 p-4 shadow-[0_12px_40px_rgba(29,78,216,0.1)] backdrop-blur-xl sm:p-4.5 space-y-3">
        <div className="pointer-events-none absolute -left-12 -bottom-12 size-40 rounded-full bg-indigo-400/15 blur-2xl" />

        <div className="flex items-center justify-between border-b border-blue-100/60 pb-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Lộ trình tiêu biểu</p>
          <span className="rounded bg-blue-100/70 px-2 py-0.5 text-[10px] font-bold text-blue-800">
            Chuẩn hóa 2026
          </span>
        </div>

        {/* 2 Flagship Tracks */}
        <div className="space-y-2">
          <div className="rounded-xl border border-blue-100/90 bg-white/85 p-2.5 shadow-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-900">Software Architecture & Cloud</span>
              <span className="text-[10px] font-semibold text-blue-700">4 Giai đoạn</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-medium border border-blue-100/80">
                <TechIcon technology="react" className="size-3" /> React 19
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-medium border border-blue-100/80">
                <TechIcon technology="docker" className="size-3" /> Docker
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-medium border border-blue-100/80">
                <TechIcon technology="apache-kafka" className="size-3" /> Kafka
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-medium border border-blue-100/80">
                <TechIcon technology="kubernetes" className="size-3" /> Kubernetes
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-100/90 bg-white/85 p-2.5 shadow-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-900">Enterprise Backend & Microservices</span>
              <span className="text-[10px] font-semibold text-emerald-700">3 Giai đoạn</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-600">
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-medium border border-emerald-100/80">
                <TechIcon technology="java" className="size-3" /> Java 21
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-medium border border-emerald-100/80">
                <TechIcon technology="spring-boot" className="size-3" /> Spring Boot
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-medium border border-emerald-100/80">
                <TechIcon technology="postgresql" className="size-3" /> PostgreSQL
              </span>
              <span>→</span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-medium border border-emerald-100/80">
                <TechIcon technology="aws" className="size-3" /> AWS
              </span>
            </div>
          </div>
        </div>

        {/* 3 Value Pillars in a Compact Horizontal Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-blue-100/60">
          <div className="flex items-center gap-1.5 rounded-lg bg-blue-50/50 p-1.5">
            <CheckCircle2 className="size-3.5 shrink-0 text-blue-600" />
            <span className="text-[10.5px] font-bold text-slate-800 leading-tight">Lộ trình chuẩn</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50/50 p-1.5">
            <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
            <span className="text-[10.5px] font-bold text-slate-800 leading-tight">Dự án thật</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg bg-indigo-50/50 p-1.5">
            <CheckCircle2 className="size-3.5 shrink-0 text-indigo-600" />
            <span className="text-[10.5px] font-bold text-slate-800 leading-tight">Chứng nhận</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CreatorShowcase() {
  return (
    <div className="flex w-full flex-col gap-4 text-foreground">
      {/* Eyebrow badge */}
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/75 px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm backdrop-blur-md">
          <GraduationCap className="size-3.5 text-blue-600" aria-hidden="true" />
          Dành cho Giảng viên & Chuyên gia công nghệ
        </span>
      </div>

      {/* Hero statement */}
      <div className="space-y-1">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl leading-tight">
          Đồng hành cùng <span className="bg-gradient-to-r from-blue-700 to-indigo-600 bg-clip-text text-transparent">NexEdu Creator</span>
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          Mở Studio riêng để thiết kế lộ trình đào tạo, xuất bản khóa học công nghệ thực chiến và kết nối với cộng đồng hàng ngàn học viên nhiệt huyết.
        </p>
      </div>

      {/* Creator Pillars Card with Tech Stack Accents */}
      <div className="space-y-2.5 rounded-2xl border border-white/80 bg-white/65 p-4 shadow-[0_12px_40px_rgba(29,78,216,0.1)] backdrop-blur-xl sm:p-5">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-white/85 p-2.5 shadow-xs">
          <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
            <Layers className="size-3.5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Creator Studio chuyên biệt</p>
            <p className="text-[10.5px] leading-relaxed text-slate-600">Công cụ biên soạn bài giảng, quản lý tài liệu, video bài tập và câu hỏi thảo luận tập trung.</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-100 bg-white/85 p-2.5 shadow-xs">
          <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
            <Award className="size-3.5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Bảo toàn bản quyền và uy tín chuyên môn</p>
            <p className="text-[10.5px] leading-relaxed text-slate-600">Được cấp Creator Credential độc lập, kiểm chứng chất lượng và xây dựng uy tín cá nhân.</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-white/85 p-2.5 shadow-xs">
          <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
            <TrendingUp className="size-3.5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Mô hình chia sẻ doanh thu minh bạch</p>
            <p className="text-[10.5px] leading-relaxed text-slate-600">Theo dõi báo cáo lượt học, doanh thu đơn hàng và yêu cầu rút tiền tiện lợi.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecoveryShowcase() {
  return (
    <div className="flex w-full flex-col gap-4 text-foreground">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-white/75 px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm backdrop-blur-md">
          <ShieldCheck className="size-3.5 text-blue-600" aria-hidden="true" />
          Bảo mật tài khoản NexEdu
        </span>
      </div>

      <div className="space-y-1">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl leading-tight">
          An toàn và khôi phục quyền truy cập
        </h2>
        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
          NexEdu áp dụng cơ chế xác thực đa lớp, mã hóa token dùng một lần và bảo vệ dữ liệu học tập của bạn ở mức cao nhất.
        </p>
      </div>

      <div className="space-y-2.5 rounded-2xl border border-white/80 bg-white/65 p-4 shadow-[0_12px_40px_rgba(29,78,216,0.1)] backdrop-blur-xl sm:p-5">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-5.5 shrink-0 items-center justify-center rounded-full bg-blue-600/10 text-blue-700">
            <CheckCircle2 className="size-3.5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Liên kết bảo mật qua Email đã xác minh</p>
            <p className="text-[10.5px] text-slate-600">Chỉ người sở hữu hộp thư mới nhận được mã OTP và liên kết phục hồi.</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-5.5 shrink-0 items-center justify-center rounded-full bg-blue-600/10 text-blue-700">
            <CheckCircle2 className="size-3.5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900">Tự động vô hiệu phiên đăng nhập cũ</p>
            <p className="text-[10.5px] text-slate-600">Khi mật khẩu thay đổi, toàn bộ phiên trên thiết bị khác sẽ được thu hồi ngay lập tức.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
