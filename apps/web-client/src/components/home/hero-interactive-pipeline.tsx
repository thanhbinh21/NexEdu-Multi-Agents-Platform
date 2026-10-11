'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Check,
  Compass,
  Cpu,
  Layers,
  Network,
  Route,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface PipelineMilestone {
  step: string;
  phase: string;
  badgeLabel: string;
  badgeType: 'direction' | 'required' | 'recommended' | 'practice';
  title: string;
  summary: string;
  topics: string[];
  icon: typeof Compass;
}

interface PipelineTrack {
  id: string;
  slug: string;
  title: string;
  shortName: string;
  roleIcon: typeof Server;
  description: string;
  milestones: PipelineMilestone[];
}

const PIPELINE_TRACKS: PipelineTrack[] = [
  {
    id: 'backend',
    slug: 'backend',
    title: 'Lập trình viên Backend',
    shortName: 'Backend',
    roleIcon: Server,
    description: 'Kiến trúc dịch vụ phân tán, xử lý dữ liệu quy mô lớn và bảo mật API.',
    milestones: [
      {
        step: '01',
        phase: 'Mục tiêu',
        badgeLabel: 'Định hướng',
        badgeType: 'direction',
        title: 'Xác định mục tiêu & Mô hình Client-Server',
        summary: 'Đánh giá kiến thức đầu vào, nắm vững vòng đời Request-Response và thiết lập môi trường.',
        topics: ['Mục tiêu sự nghiệp', 'Client-Server', 'Đánh giá đầu vào'],
        icon: Compass,
      },
      {
        step: '02',
        phase: 'Cốt lõi',
        badgeLabel: 'Bắt buộc',
        badgeType: 'required',
        title: 'Nền tảng giao thức & Cấu trúc dữ liệu',
        summary: 'Nắm chắc HTTP/REST API, cấu trúc dữ liệu, thuật toán cơ bản, dòng lệnh Linux và Git.',
        topics: ['HTTP & REST', 'Cấu trúc dữ liệu', 'Linux CLI', 'Git'],
        icon: Layers,
      },
      {
        step: '03',
        phase: 'Chuyên môn',
        badgeLabel: 'Khuyến nghị',
        badgeType: 'recommended',
        title: 'Ngôn ngữ chính & Hệ quản trị CSDL',
        summary: 'Làm chủ Java/Spring Boot hoặc Node.js, thiết kế quan hệ SQL, tối ưu chỉ mục và Cache Redis.',
        topics: ['Java / Node.js / Go', 'PostgreSQL / SQL', 'Redis Cache'],
        icon: Cpu,
      },
      {
        step: '04',
        phase: 'Thực chiến',
        badgeLabel: 'Kiểm chứng',
        badgeType: 'practice',
        title: 'Đóng gói Docker, CI/CD & Đánh giá năng lực',
        summary: 'Xây dựng dự án thực tế, đóng gói container, thiết lập luồng CI/CD và làm bài kiểm tra ôn tập.',
        topics: ['Docker', 'CI/CD Pipeline', 'Trắc nghiệm kiểm chứng'],
        icon: Award,
      },
    ],
  },
  {
    id: 'frontend',
    slug: 'frontend',
    title: 'Lập trình viên Frontend',
    shortName: 'Frontend',
    roleIcon: Terminal,
    description: 'Xây dựng giao diện tương tác cao, chuẩn trải nghiệm người dùng và Web Vitals.',
    milestones: [
      {
        step: '01',
        phase: 'Mục tiêu',
        badgeLabel: 'Định hướng',
        badgeType: 'direction',
        title: 'Hiểu cơ chế trình duyệt & Mục tiêu UI/UX',
        summary: 'Cách trình duyệt render trang, nguyên lý thiết kế tương tác và kế hoạch học tập.',
        topics: ['Browser & DOM', 'UI/UX Standards', 'Kế hoạch học tập'],
        icon: Compass,
      },
      {
        step: '02',
        phase: 'Cốt lõi',
        badgeLabel: 'Bắt buộc',
        badgeType: 'required',
        title: 'HTML5 ngữ nghĩa, CSS3 & JavaScript ES6+',
        summary: 'Cấu trúc DOM ngữ nghĩa, Responsive với Flexbox/Grid, và JavaScript bất đồng bộ.',
        topics: ['HTML5 Semantic', 'Modern CSS & Grid', 'JavaScript ES6+'],
        icon: Layers,
      },
      {
        step: '03',
        phase: 'Chuyên môn',
        badgeLabel: 'Khuyến nghị',
        badgeType: 'recommended',
        title: 'React/Next.js, TypeScript & Quản lý trạng thái',
        summary: 'Phát triển SPA/SSR với React và Next.js, kiểu dữ liệu với TypeScript và tối ưu render.',
        topics: ['React & Next.js', 'TypeScript', 'Tailwind CSS'],
        icon: Cpu,
      },
      {
        step: '04',
        phase: 'Thực chiến',
        badgeLabel: 'Kiểm chứng',
        badgeType: 'practice',
        title: 'Kiểm thử Playwright, Web Vitals & Production',
        summary: 'Tối ưu chỉ số Core Web Vitals, viết automated test và triển khai dự án thực tế.',
        topics: ['Web Vitals', 'Testing & CI', 'Trắc nghiệm kiểm chứng'],
        icon: Award,
      },
    ],
  },
  {
    id: 'devops',
    slug: 'devops',
    title: 'Kỹ sư DevOps & Cloud',
    shortName: 'DevOps',
    roleIcon: Route,
    description: 'Tự động hóa hạ tầng, đảm bảo tính sẵn sàng cao và liên tục của dịch vụ.',
    milestones: [
      {
        step: '01',
        phase: 'Mục tiêu',
        badgeLabel: 'Định hướng',
        badgeType: 'direction',
        title: 'Văn hóa DevOps & Vòng đời phần mềm',
        summary: 'Mục tiêu hạ tầng tin cậy, thỏa thuận mức độ dịch vụ SLA/SLO và mô hình phân phối.',
        topics: ['Văn hóa DevOps', 'Vòng đời CI/CD', 'Hạ tầng tin cậy'],
        icon: Compass,
      },
      {
        step: '02',
        phase: 'Cốt lõi',
        badgeLabel: 'Bắt buộc',
        badgeType: 'required',
        title: 'Linux SysAdmin & Mạng máy tính',
        summary: 'Quản trị dòng lệnh Linux, Bash scripting, giao thức TCP/IP, DNS và cấu hình bảo mật SSH.',
        topics: ['Linux SysAdmin', 'Bash Scripting', 'TCP/IP & DNS'],
        icon: Layers,
      },
      {
        step: '03',
        phase: 'Chuyên môn',
        badgeLabel: 'Khuyến nghị',
        badgeType: 'recommended',
        title: 'Docker, Kubernetes & Infrastructure as Code',
        summary: 'Đóng gói container với Docker, điều phối Kubernetes và khai báo hạ tầng Terraform.',
        topics: ['Docker Container', 'Kubernetes (K8s)', 'IaC Terraform'],
        icon: Cpu,
      },
      {
        step: '04',
        phase: 'Thực chiến',
        badgeLabel: 'Kiểm chứng',
        badgeType: 'practice',
        title: 'Giám sát Prometheus/Grafana & Sẵn sàng chịu tải',
        summary: 'Thiết lập hệ thống quan sát toàn diện, quản lý log tập trung và diễn tập sự cố.',
        topics: ['Prometheus & Grafana', 'Cloud AWS/GCP', 'Trắc nghiệm kiểm chứng'],
        icon: Award,
      },
    ],
  },
  {
    id: 'ai-ml-engineer',
    slug: 'ai-ml-engineer',
    title: 'Kỹ sư AI & Machine Learning',
    shortName: 'AI / ML',
    roleIcon: Sparkles,
    description: 'Xây dựng mô hình học máy, mạng nơ-ron sâu và ứng dụng RAG/LLM vào thực tiễn.',
    milestones: [
      {
        step: '01',
        phase: 'Mục tiêu',
        badgeLabel: 'Định hướng',
        badgeType: 'direction',
        title: 'Định hướng bài toán AI & Toán nền tảng',
        summary: 'Xác định bài toán AI, ôn tập xác suất thống kê thực nghiệm và đại số tuyến tính.',
        topics: ['Xác suất thống kê', 'Đại số tuyến tính', 'Mục tiêu ứng dụng AI'],
        icon: Compass,
      },
      {
        step: '02',
        phase: 'Cốt lõi',
        badgeLabel: 'Bắt buộc',
        badgeType: 'required',
        title: 'Lập trình Python & Khám phá dữ liệu',
        summary: 'Khai thác thư viện khoa học dữ liệu NumPy, Pandas và trực quan hóa dữ liệu trực quan.',
        topics: ['Python Data Science', 'NumPy & Pandas', 'Xử lý dữ liệu'],
        icon: Layers,
      },
      {
        step: '03',
        phase: 'Chuyên môn',
        badgeLabel: 'Khuyến nghị',
        badgeType: 'recommended',
        title: 'Machine Learning, Deep Learning & LLM/RAG',
        summary: 'Huấn luyện mạng nơ-ron với PyTorch, xây dựng hệ thống kiến thức mở rộng RAG.',
        topics: ['Scikit-Learn', 'PyTorch Deep Learning', 'LLM & RAG'],
        icon: Cpu,
      },
      {
        step: '04',
        phase: 'Thực chiến',
        badgeLabel: 'Kiểm chứng',
        badgeType: 'practice',
        title: 'Quy trình MLOps, Triển khai & Tối ưu suy luận',
        summary: 'Đóng gói API dự đoán, theo dõi mô hình với MLflow và kiểm định độ chuẩn xác.',
        topics: ['MLOps & FastAPI', 'MLflow Tracking', 'Trắc nghiệm kiểm chứng'],
        icon: Award,
      },
    ],
  },
];

function getBadgeStyles(badgeType: PipelineMilestone['badgeType']) {
  switch (badgeType) {
    case 'direction':
      return 'border-sky-300 bg-sky-50 text-sky-800';
    case 'required':
      return 'border-blue-400/50 bg-blue-50 text-blue-900 font-bold';
    case 'recommended':
      return 'border-indigo-300 bg-indigo-50 text-indigo-900';
    case 'practice':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900 font-bold';
  }
}

function getNodeStyles(badgeType: PipelineMilestone['badgeType'], isActive: boolean) {
  if (isActive) {
    return 'border-primary bg-primary text-white shadow-sm shadow-primary/30';
  }
  switch (badgeType) {
    case 'direction':
      return 'border-sky-400 bg-white text-sky-700';
    case 'required':
      return 'border-primary/60 bg-white text-primary';
    case 'recommended':
      return 'border-indigo-400/70 bg-white text-indigo-700';
    case 'practice':
      return 'border-emerald-500/70 bg-white text-emerald-700';
  }
}

export function HeroInteractivePipeline() {
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [activeMilestoneIndex, setActiveMilestoneIndex] = useState(1); // Default to milestone 02 (Core Prerequisite)

  const currentTrack = PIPELINE_TRACKS[selectedTrackIndex] ?? PIPELINE_TRACKS[0];

  return (
    <div className="relative flex flex-col gap-2.5 rounded-2xl border border-white/85 bg-white/80 p-4 shadow-lg shadow-blue-900/5 backdrop-blur-md transition-all sm:p-5">
      {/* Top Header with title and live indicator */}
      <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Network className="size-3" aria-hidden="true" />
          </span>
          <span className="text-xs font-bold text-foreground truncate">Hành trình học tập</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <span className="inline-block size-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
            Pipeline động
          </span>
        </div>
        <Badge variant="outline" className="shrink-0 border-primary/20 bg-primary/5 text-[10px] font-semibold text-primary py-0">
          4 Mốc chuẩn hóa
        </Badge>
      </div>

      {/* Role Switcher Tabs */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Chọn lộ trình:</span>
          <span className="font-semibold text-foreground truncate max-w-[200px]">{currentTrack.title}</span>
        </div>
        <div
          role="tablist"
          aria-label="Chọn lộ trình công nghệ"
          className="grid grid-cols-4 gap-1 rounded-lg border border-border/60 bg-muted/30 p-1"
        >
          {PIPELINE_TRACKS.map((track, idx) => {
            const isSelected = idx === selectedTrackIndex;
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
                }}
                className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-all ${
                  isSelected
                    ? 'bg-white text-primary shadow-xs ring-1 ring-primary/25 font-bold'
                    : 'text-muted-foreground hover:bg-white/60 hover:text-foreground'
                }`}
              >
                <track.roleIcon className="size-2.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{track.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Pipeline Milestones Container */}
      <div
        id={`panel-${currentTrack.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${currentTrack.id}`}
        className="relative my-0.5 flex flex-col gap-2"
      >
        {/* Animated Connector Stem - Centered at 26px (10px padding + 16px center of w-8 node) */}
        <div className="pointer-events-none absolute bottom-4 left-[25px] top-4 w-0.5" aria-hidden="true">
          {/* Static Background Rail */}
          <div className="h-full w-full bg-primary/20" />
          {/* Animated Flowing Pulse Line */}
          <div className="absolute inset-0 w-full overflow-hidden">
            <svg
              className="h-full w-full"
              viewBox="0 0 2 240"
              preserveAspectRatio="none"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <line
                x1="1"
                y1="0"
                x2="1"
                y2="240"
                stroke="hsl(var(--primary))"
                strokeWidth="2"
                strokeDasharray="6 6"
                className="animate-pipeline-flow"
              />
            </svg>
          </div>
        </div>

        {/* Milestone Cards */}
        {currentTrack.milestones.map((milestone, idx) => {
          const isActive = idx === activeMilestoneIndex;
          const MilestoneIcon = milestone.icon;

          return (
            <div
              key={milestone.step}
              role="button"
              tabIndex={0}
              aria-expanded={isActive}
              onClick={() => setActiveMilestoneIndex(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveMilestoneIndex(idx);
                }
              }}
              onMouseEnter={() => setActiveMilestoneIndex(idx)}
              className={`group relative flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isActive
                  ? 'border-primary/50 bg-white/95 shadow-sm shadow-primary/10 ring-1 ring-primary/20'
                  : 'border-border/60 bg-white/50 hover:border-border hover:bg-white/80'
              }`}
            >
              {/* Milestone Node on the Track */}
              <div className="relative z-10 flex size-8 shrink-0 items-center justify-center">
                <div
                  className={`flex size-8 items-center justify-center rounded-lg border-2 font-mono text-[11px] font-bold transition-all duration-200 ${getNodeStyles(
                    milestone.badgeType,
                    isActive,
                  )}`}
                >
                  <MilestoneIcon className="size-3.5" aria-hidden="true" />
                </div>

                {/* Animated Breathing Halo on the Active Node */}
                {isActive && (
                  <div
                    className="pointer-events-none absolute -inset-1 rounded-xl border-2 border-primary/30 animate-pulse-ring"
                    aria-hidden="true"
                  />
                )}
              </div>

              {/* Milestone Content */}
              <div className="flex flex-1 flex-col gap-1 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-primary">
                      {milestone.step}
                    </span>
                    <h3 className="text-xs font-bold text-foreground transition-colors group-hover:text-primary">
                      {milestone.title}
                    </h3>
                  </div>

                  <span
                    className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9.5px] font-medium transition-colors ${getBadgeStyles(
                      milestone.badgeType,
                    )}`}
                  >
                    {milestone.badgeLabel}
                  </span>
                </div>

                {/* Tags List */}
                <div className="flex flex-wrap gap-1">
                  {milestone.topics.map((topic) => (
                    <span
                      key={topic}
                      className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                        isActive
                          ? 'border border-primary/20 bg-primary/10 text-primary font-semibold'
                          : 'bg-muted/60 text-muted-foreground'
                      }`}
                    >
                      {topic}
                    </span>
                  ))}
                </div>

                {/* Expanded Focus Details when active */}
                {isActive && (
                  <div className="mt-0.5 flex flex-col gap-1 border-t border-border/40 pt-1 text-[11px] leading-snug text-muted-foreground animate-fade-up">
                    <p className="line-clamp-2">{milestone.summary}</p>
                    <div className="flex items-center gap-2 text-[10px] font-medium text-primary">
                      <span className="inline-flex items-center gap-1">
                        <Check className="size-3 text-emerald-600" aria-hidden="true" />
                        Tóm lược tiếng Việt
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="size-3 text-blue-600" aria-hidden="true" />
                        Tài nguyên mở & Creator
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Card Footer with Direct Exploration Link */}
      <div className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
        <span className="text-[10.5px] text-muted-foreground">
          Chọn mốc để xem chi tiết lộ trình
        </span>
        <Link
          href={`/roadmaps/${currentTrack.slug}`}
          className="inline-flex items-center gap-1 font-bold text-primary transition-transform hover:translate-x-0.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-md"
        >
          Khám phá {currentTrack.shortName}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
