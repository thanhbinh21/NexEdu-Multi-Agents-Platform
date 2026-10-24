'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Cpu,
  Layers,
  Route,
  Server,
  Sparkles,
} from 'lucide-react';
import {
  AiBrainIcon,
  BackendRoleIcon,
  DevopsRoleIcon,
  DockerIcon,
  FrontendRoleIcon,
  GitIcon,
  JavaIcon,
  LinuxIcon,
  PostgresIcon,
  PythonIcon,
  ReactIcon,
  SpringBootIcon,
} from '@/components/roadmap/reader/tech-icons';

interface PipelineMilestone {
  step: string;
  phaseLabel: string;
  title: string;
  focus: string;
  topics: Array<{ name: string; tech?: string }>;
  icon: typeof Compass;
}

interface PipelineTrack {
  id: string;
  slug: string;
  title: string;
  shortName: string;
  roleIcon: typeof Server;
  milestones: PipelineMilestone[];
}

const PIPELINE_TRACKS: PipelineTrack[] = [
  {
    id: 'backend',
    slug: 'backend',
    title: 'Lập trình viên Backend',
    shortName: 'Backend',
    roleIcon: BackendRoleIcon as unknown as typeof Server,
    milestones: [
      {
        step: '01',
        phaseLabel: 'Nền tảng',
        title: 'Mạng & Giao thức REST',
        focus: 'Hiểu vòng đời Request, HTTP/2 và kiến trúc Client-Server',
        topics: [
          { name: 'Client-Server' },
          { name: 'HTTP & REST' },
        ],
        icon: Compass,
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        title: 'Hệ điều hành & Quản lý mã nguồn',
        focus: 'Làm chủ Git branching, Linux shell và cấu trúc dữ liệu',
        topics: [
          { name: 'Git', tech: 'git' },
          { name: 'Linux', tech: 'linux' },
          { name: 'Cấu trúc dữ liệu' },
        ],
        icon: Layers,
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        title: 'Java, Spring Boot & Cơ sở dữ liệu SQL',
        focus: 'Xây dựng REST API chuẩn doanh nghiệp, tối ưu SQL và Transaction',
        topics: [
          { name: 'Java', tech: 'java' },
          { name: 'Spring Boot', tech: 'spring' },
          { name: 'PostgreSQL', tech: 'sql' },
        ],
        icon: Cpu,
      },
      {
        step: '04',
        phaseLabel: 'Thực chiến',
        title: 'Đóng gói Docker & Kiểm chứng năng lực',
        focus: 'Đóng gói container, kiểm thử tự động và bài đánh giá năng lực',
        topics: [
          { name: 'Docker', tech: 'docker' },
          { name: 'CI/CD' },
          { name: 'Trắc nghiệm kiểm chứng' },
        ],
        icon: Award,
      },
    ],
  },
  {
    id: 'frontend',
    slug: 'frontend',
    title: 'Lập trình viên Frontend',
    shortName: 'Frontend',
    roleIcon: FrontendRoleIcon as unknown as typeof Server,
    milestones: [
      {
        step: '01',
        phaseLabel: 'Nền tảng',
        title: 'Nguyên lý Render & Web Semantics',
        focus: 'Cơ chế DOM/CSSOM của trình duyệt và chuẩn Web Accessibility',
        topics: [
          { name: 'DOM & CSSOM' },
          { name: 'HTML5 Semantic' },
        ],
        icon: Compass,
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        title: 'JavaScript ES6+, Modern CSS & Git',
        focus: 'Lập trình bất đồng bộ, Flexbox, CSS Grid và quản lý mã nguồn',
        topics: [
          { name: 'JavaScript ES6+' },
          { name: 'Git', tech: 'git' },
          { name: 'CSS Grid & Flexbox' },
        ],
        icon: Layers,
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        title: 'React 19, TypeScript & Quản lý trạng thái',
        focus: 'Phát triển Component tái sử dụng, static typing và Server Actions',
        topics: [
          { name: 'React 19', tech: 'react' },
          { name: 'TypeScript' },
          { name: 'Tailwind CSS' },
        ],
        icon: Cpu,
      },
      {
        step: '04',
        phaseLabel: 'Thực chiến',
        title: 'Kiểm thử, Core Web Vitals & Docker',
        focus: 'Tối ưu hiệu năng LCP/CLS, viết E2E test và đóng gói triển khai',
        topics: [
          { name: 'Playwright' },
          { name: 'Web Vitals' },
          { name: 'Docker', tech: 'docker' },
        ],
        icon: Award,
      },
    ],
  },
  {
    id: 'devops',
    slug: 'devops',
    title: 'Kỹ sư DevOps & Cloud',
    shortName: 'DevOps',
    roleIcon: DevopsRoleIcon as unknown as typeof Server,
    milestones: [
      {
        step: '01',
        phaseLabel: 'Nền tảng',
        title: 'Văn hóa DevOps & Vòng đời CI/CD',
        focus: 'Mục tiêu hệ thống tin cậy, quy chuẩn SLA/SLO và luồng phát hành',
        topics: [
          { name: 'DevOps Culture' },
          { name: 'CI/CD Pipeline' },
        ],
        icon: Compass,
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        title: 'Linux SysAdmin & Tự động hóa Bash',
        focus: 'Quản trị hệ thống Linux, mạng TCP/IP, SSH hardening và script',
        topics: [
          { name: 'Linux', tech: 'linux' },
          { name: 'Git', tech: 'git' },
          { name: 'Networking TCP/IP' },
        ],
        icon: Layers,
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        title: 'Docker, Kubernetes & Infrastructure as Code',
        focus: 'Đóng gói multi-stage, điều phối cụm K8s và khai báo hạ tầng',
        topics: [
          { name: 'Docker', tech: 'docker' },
          { name: 'Kubernetes' },
          { name: 'Terraform' },
        ],
        icon: Cpu,
      },
      {
        step: '04',
        phaseLabel: 'Thực chiến',
        title: 'Giám sát Prometheus & Đánh giá năng lực',
        focus: 'Thu thập Metrics/Logs, cảnh báo sự cố và bài kiểm chứng năng lực',
        topics: [
          { name: 'Prometheus & Grafana' },
          { name: 'Observability' },
          { name: 'Trắc nghiệm kiểm chứng' },
        ],
        icon: Award,
      },
    ],
  },
  {
    id: 'ai-ml-engineer',
    slug: 'ai-ml-engineer',
    title: 'Kỹ sư AI & Machine Learning',
    shortName: 'AI / ML',
    roleIcon: AiBrainIcon as unknown as typeof Server,
    milestones: [
      {
        step: '01',
        phaseLabel: 'Nền tảng',
        title: 'Toán học nền tảng & Bài toán AI',
        focus: 'Xác suất thống kê, đại số tuyến tính và phân loại bài toán học máy',
        topics: [
          { name: 'Xác suất thống kê' },
          { name: 'Đại số tuyến tính' },
        ],
        icon: Compass,
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        title: 'Python, Xử lý dữ liệu & SQL',
        focus: 'Lập trình Python chuyên sâu, thư viện NumPy/Pandas và truy vấn CSDL',
        topics: [
          { name: 'Python', tech: 'python' },
          { name: 'SQL', tech: 'sql' },
          { name: 'Git', tech: 'git' },
        ],
        icon: Layers,
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        title: 'Mô hình Machine Learning & Deep Learning',
        focus: 'Huấn luyện mạng nơ-ron, đánh giá sai số và tối ưu siêu tham số',
        topics: [
          { name: 'PyTorch / TensorFlow' },
          { name: 'Deep Learning' },
        ],
        icon: Cpu,
      },
      {
        step: '04',
        phaseLabel: 'Thực chiến',
        title: 'Ứng dụng LLM, RAG & Đóng gói Docker',
        focus: 'Xây dựng hệ thống RAG thông minh, đóng gói service và kiểm chứng',
        topics: [
          { name: 'LLM & RAG' },
          { name: 'Docker', tech: 'docker' },
          { name: 'Trắc nghiệm kiểm chứng' },
        ],
        icon: Award,
      },
    ],
  },
];

function renderTechMiniBadge(tech?: string) {
  if (!tech) return null;
  switch (tech) {
    case 'docker':
      return <DockerIcon size={14} className="shrink-0" />;
    case 'java':
      return <JavaIcon size={14} className="shrink-0" />;
    case 'git':
      return <GitIcon size={14} className="shrink-0" />;
    case 'react':
      return <ReactIcon size={14} className="shrink-0" />;
    case 'python':
      return <PythonIcon size={14} className="shrink-0" />;
    case 'sql':
      return <PostgresIcon size={14} className="shrink-0" />;
    case 'spring':
      return <SpringBootIcon size={14} className="shrink-0" />;
    case 'linux':
      return <LinuxIcon size={14} className="shrink-0" />;
    default:
      return null;
  }
}

export function HeroInteractivePipeline() {
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [activeMilestoneIndex, setActiveMilestoneIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const currentTrack = PIPELINE_TRACKS[selectedTrackIndex] ?? PIPELINE_TRACKS[0];

  // Automated cycling loop: 0 -> 1 -> 2 -> 3 -> 0 every 3.5s
  // Automatically pauses when user hovers or focuses the panel
  // Respects prefers-reduced-motion media query
  useEffect(() => {
    if (isPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const interval = setInterval(() => {
      setActiveMilestoneIndex((prev) => (prev + 1) % currentTrack.milestones.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [currentTrack.milestones.length, isPaused]);

  const handleStepClick = useCallback((idx: number) => {
    setActiveMilestoneIndex(idx);
  }, []);

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative flex flex-col gap-3.5 rounded-3xl border border-white/90 bg-white/80 p-4.5 shadow-xl shadow-blue-900/10 backdrop-blur-2xl transition-all sm:p-5 md:p-6"
    >
      {/* Top Header: Title, Live Journey Badge, Step Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-2xs">
            <Route className="size-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-foreground">Hành trình học tập chuẩn hóa</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/60">
                <span className="inline-block size-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                {isPaused ? 'Đang xem mốc' : 'Tự động chạy'}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Bước {activeMilestoneIndex + 1}/{currentTrack.milestones.length} · {currentTrack.milestones[activeMilestoneIndex]?.phaseLabel}
            </span>
          </div>
        </div>

        {/* Milestone Progress Indicators (1 2 3 4) */}
        <div className="flex items-center gap-1">
          {currentTrack.milestones.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleStepClick(i)}
              aria-label={`Chuyển tới bước ${i + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                i === activeMilestoneIndex
                  ? 'w-6 bg-primary'
                  : i < activeMilestoneIndex
                    ? 'w-2 bg-emerald-500'
                    : 'w-2 bg-muted'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Role Track Switcher Tabs with Authentic Role Icons */}
      <div className="flex flex-col gap-1.5">
        <div
          role="tablist"
          aria-label="Chọn lộ trình công nghệ"
          className="grid grid-cols-4 gap-1 rounded-xl border border-border/60 bg-muted/40 p-1"
        >
          {PIPELINE_TRACKS.map((track, idx) => {
            const isSelected = idx === selectedTrackIndex;
            const RoleIcon = track.roleIcon;
            return (
              <button
                key={track.id}
                role="tab"
                type="button"
                id={`tab-${track.id}`}
                aria-selected={isSelected}
                aria-controls={`panel-${track.id}`}
                onClick={() => {
                  setSelectedTrackIndex(idx);
                  setActiveMilestoneIndex(0);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  isSelected
                    ? 'bg-white text-primary shadow-xs ring-1 ring-primary/25 font-bold'
                    : 'text-muted-foreground hover:bg-white/60 hover:text-foreground'
                }`}
              >
                <RoleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{track.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Milestones Container */}
      <div
        id={`panel-${currentTrack.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${currentTrack.id}`}
        className="relative my-0.5 flex flex-col gap-2.5"
      >
        {/* Animated Connecting Vertical Rail */}
        <div className="pointer-events-none absolute bottom-5 left-[23px] top-5 w-0.5" aria-hidden="true">
          {/* Base rail */}
          <div className="h-full w-full bg-primary/15" />
          {/* Active progress fill */}
          <div
            className="absolute top-0 left-0 w-full bg-gradient-to-b from-primary to-blue-600 transition-all duration-500 ease-out"
            style={{
              height: `${(activeMilestoneIndex / (currentTrack.milestones.length - 1)) * 100}%`,
            }}
          />
        </div>

        {/* 4 Milestone Cards */}
        {currentTrack.milestones.map((milestone, idx) => {
          const isActive = idx === activeMilestoneIndex;
          const isCompleted = idx < activeMilestoneIndex;
          const MilestoneIcon = milestone.icon;

          return (
            <div
              key={milestone.step}
              role="button"
              tabIndex={0}
              aria-expanded={isActive}
              onClick={() => handleStepClick(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleStepClick(idx);
                }
              }}
              className={`group relative flex items-start gap-3 rounded-2xl border p-3 text-left transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                isActive
                  ? 'border-primary/50 bg-white/95 shadow-md shadow-primary/10 ring-1 ring-primary/25'
                  : 'border-border/60 bg-white/60 hover:border-border hover:bg-white/85'
              }`}
            >
              {/* Milestone Step Node */}
              <div className="relative z-10 flex size-7 shrink-0 items-center justify-center">
                <div
                  className={`flex size-7 items-center justify-center rounded-xl border-2 font-mono text-[11px] font-bold transition-all duration-300 ${
                    isActive
                      ? 'border-primary bg-primary text-white shadow-sm shadow-primary/30 scale-105'
                      : isCompleted
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-border/80 bg-white text-muted-foreground'
                  }`}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <MilestoneIcon className="size-3.5" aria-hidden="true" />
                  )}
                </div>

                {/* Breathing Halo Ring around Active Node */}
                {isActive && (
                  <div
                    className="pointer-events-none absolute -inset-1 rounded-2xl border-2 border-primary/40 animate-pulse-ring"
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Milestone Content Body */}
              <div className="flex flex-1 flex-col gap-1 overflow-hidden min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-black text-primary">
                      {milestone.step}
                    </span>
                    <h3 className="text-xs sm:text-[13px] font-bold text-foreground transition-colors group-hover:text-primary truncate">
                      {milestone.title}
                    </h3>
                  </div>

                  {/* Stage Tag */}
                  <span
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                      isActive
                        ? 'border border-primary/30 bg-primary/10 text-primary'
                        : isCompleted
                          ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {milestone.phaseLabel}
                  </span>
                </div>

                {/* Short Focus Line */}
                <p className="text-[11px] text-muted-foreground line-clamp-1">
                  {milestone.focus}
                </p>

                {/* Tech Badges with prominent logos */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {milestone.topics.map((topic) => (
                    <span
                      key={topic.name}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'border border-primary/25 bg-primary/10 text-primary font-semibold shadow-2xs'
                          : 'border border-border/60 bg-white/70 text-muted-foreground'
                      }`}
                    >
                      {renderTechMiniBadge(topic.tech)}
                      <span>{topic.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Card Footer with Direct Roadmap Link */}
      <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
        <span className="text-[11px] text-muted-foreground">
          Tự động chuyển mốc · Nhấp để xem chi tiết
        </span>
        <Link
          href={`/roadmaps/${currentTrack.slug}`}
          className="inline-flex items-center gap-1 font-bold text-primary transition-transform hover:translate-x-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
        >
          Khám phá lộ trình {currentTrack.shortName}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
