'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Container,
  Cpu,
  Database,
  ExternalLink,
  Server,
} from 'lucide-react';
import { TechIcon } from '@/components/ui/tech-icon';
import { cn } from '@/lib/utils';

type TierKind = 'core' | 'recommended' | 'optional';

interface ShowcaseTopic {
  id: string;
  title: string;
  tier: TierKind;
  tierLabel: string;
  tech?: string;
  summary: string;
  sourceLabel: string;
}

interface ShowcaseTrack {
  id: string;
  slug: string;
  shortName: string;
  title: string;
  topicCount: number;
  roleIcon: typeof Server;
  topics: ShowcaseTopic[];
}

const TIER_BADGE_CLASS: Record<TierKind, string> = {
  core: 'border-primary/25 bg-primary/[0.08] text-primary',
  recommended: 'border-sky-200 bg-sky-50 text-sky-800',
  optional: 'border-slate-200 bg-slate-100 text-slate-700',
};

const SHOWCASE_TRACKS: ShowcaseTrack[] = [
  {
    id: 'backend',
    slug: 'backend',
    shortName: 'Backend',
    title: 'Lập trình viên Backend',
    topicCount: 44,
    roleIcon: Server,
    topics: [
      {
        id: 'http-rest',
        title: 'HTTP & Giao thức REST',
        tier: 'core',
        tierLabel: 'Cốt lõi',
        summary: 'Nắm vững vòng đời request/response, status code, idempotency và thiết kế tài nguyên RESTful.',
        sourceLabel: 'RFC 9110 · MDN HTTP',
      },
      {
        id: 'java-spring',
        title: 'Java & Spring Boot',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'spring-boot',
        summary: 'Xây dựng service phân tầng, Dependency Injection, validation và xử lý giao dịch với Spring.',
        sourceLabel: 'Spring Framework Docs',
      },
      {
        id: 'postgresql',
        title: 'PostgreSQL & Indexing',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'postgresql',
        summary: 'Thiết kế lược đồ chuẩn hóa, tối ưu truy vấn bằng B-Tree index và kiểm soát transaction.',
        sourceLabel: 'PostgreSQL Official Docs',
      },
      {
        id: 'docker',
        title: 'Đóng gói Docker & CI/CD',
        tier: 'optional',
        tierLabel: 'Mở rộng',
        tech: 'docker',
        summary: 'Multi-stage Dockerfile, compose môi trường phát triển và quy trình kiểm thử tự động.',
        sourceLabel: 'Docker Official Docs',
      },
    ],
  },
  {
    id: 'frontend',
    slug: 'frontend',
    shortName: 'Frontend',
    title: 'Lập trình viên Frontend',
    topicCount: 28,
    roleIcon: Code2,
    topics: [
      {
        id: 'dom-semantics',
        title: 'DOM, CSSOM & Semantics',
        tier: 'core',
        tierLabel: 'Cốt lõi',
        summary: 'Hiểu cây hiển thị của trình duyệt, cấu trúc HTML ngữ nghĩa và tiêu chuẩn truy cập WCAG.',
        sourceLabel: 'MDN Web Docs · W3C',
      },
      {
        id: 'react',
        title: 'React & Quản lý trạng thái',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'react',
        summary: 'Thiết kế component thuần khiết, Server/Client boundary và tối ưu vòng đời render.',
        sourceLabel: 'React Official Docs',
      },
      {
        id: 'typescript',
        title: 'TypeScript & Type Safety',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        summary: 'Kiểm soát kiểu dữ liệu từ API contract tới UI form với discriminated unions và Zod.',
        sourceLabel: 'TypeScript Handbook',
      },
      {
        id: 'web-vitals',
        title: 'Core Web Vitals & Playwright',
        tier: 'optional',
        tierLabel: 'Mở rộng',
        tech: 'docker',
        summary: 'Đo lường LCP/CLS, tối ưu bundle và viết kiểm thử giao diện end-to-end.',
        sourceLabel: 'web.dev · Playwright Docs',
      },
    ],
  },
  {
    id: 'devops',
    slug: 'devops',
    shortName: 'DevOps',
    title: 'Kỹ sư DevOps',
    topicCount: 24,
    roleIcon: Container,
    topics: [
      {
        id: 'linux-net',
        title: 'Linux & Mạng TCP/IP',
        tier: 'core',
        tierLabel: 'Cốt lõi',
        tech: 'linux',
        summary: 'Quản trị tiến trình, phân quyền hệ thống tệp, DNS, TLS và chẩn đoán kết nối mạng.',
        sourceLabel: 'Linux Kernel · man7.org',
      },
      {
        id: 'git-ci',
        title: 'Git Workflow & CI/CD',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'git',
        summary: 'Tự động hóa build, kiểm thử bảo mật và triển khai nhất quán qua pipeline.',
        sourceLabel: 'Pro Git · GitHub Actions Docs',
      },
      {
        id: 'docker-k8s',
        title: 'Docker & Kubernetes',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'docker',
        summary: 'Cô lập container, health probe, rolling update và điều phối tài nguyên trên cụm.',
        sourceLabel: 'Kubernetes Docs',
      },
      {
        id: 'observability',
        title: 'Giám sát Metrics & Logs',
        tier: 'optional',
        tierLabel: 'Mở rộng',
        summary: 'Thu thập chỉ số Prometheus, thiết lập cảnh báo SLO và truy vết sự cố phân tán.',
        sourceLabel: 'Prometheus · OpenTelemetry',
      },
    ],
  },
  {
    id: 'ai-ml-engineer',
    slug: 'ai-ml-engineer',
    shortName: 'AI / ML',
    title: 'Kỹ sư AI & ML',
    topicCount: 30,
    roleIcon: Cpu,
    topics: [
      {
        id: 'math-stats',
        title: 'Xác suất & Đại số tuyến tính',
        tier: 'core',
        tierLabel: 'Cốt lõi',
        summary: 'Nắm trực giác ma trận, phân phối xác suất, hàm mất mát và tối ưu gradient.',
        sourceLabel: 'MIT OCW · Stanford CS229',
      },
      {
        id: 'python-sql',
        title: 'Python & Xử lý dữ liệu SQL',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        tech: 'python',
        summary: 'Làm sạch dữ liệu với NumPy/Pandas và truy vấn tập dữ liệu lớn hiệu quả.',
        sourceLabel: 'Python Docs · Pandas',
      },
      {
        id: 'deep-learning',
        title: 'Machine & Deep Learning',
        tier: 'recommended',
        tierLabel: 'Khuyến nghị',
        summary: 'Huấn luyện mô hình, kiểm soát overfitting và đánh giá bằng tập kiểm thử độc lập.',
        sourceLabel: 'PyTorch Tutorials',
      },
      {
        id: 'llm-rag',
        title: 'Ứng dụng LLM & RAG có kiểm chứng',
        tier: 'optional',
        tierLabel: 'Mở rộng',
        tech: 'docker',
        summary: 'Thiết kế pipeline truy xuất ngữ cảnh, trích dẫn nguồn và đánh giá độ tin cậy câu trả lời.',
        sourceLabel: 'Anthropic · Hugging Face Docs',
      },
    ],
  },
];

function TopicTechBadge({ tech }: { tech?: string }) {
  if (!tech) {
    return <BookOpen className="size-4 text-primary" aria-hidden="true" />;
  }
  if (tech === 'sql') {
    return <Database className="size-4 text-primary" aria-hidden="true" />;
  }
  return <TechIcon technology={tech} size={16} className="shrink-0" />;
}

export function HeroRoadmapShowcase() {
  const [selectedTrackIdx, setSelectedTrackIdx] = useState(0);
  const [selectedTopicIdx, setSelectedTopicIdx] = useState(0);

  const track = SHOWCASE_TRACKS[selectedTrackIdx] ?? SHOWCASE_TRACKS[0];
  const activeTopic = track.topics[selectedTopicIdx] ?? track.topics[0];

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.16)] sm:p-5">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Bản đồ kỹ năng mẫu trên NexEdu</p>
          <p className="truncate text-sm font-semibold text-slate-900">{track.title}</p>
        </div>
        <span className="rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
          {track.topicCount} chủ đề
        </span>
      </div>

      {/* Role track switcher */}
      <div
        role="tablist"
        aria-label="Chọn lộ trình công nghệ"
        className="mt-3.5 grid grid-cols-4 gap-1 rounded-xl border border-slate-200/75 bg-slate-50/90 p-1"
      >
        {SHOWCASE_TRACKS.map((item, idx) => {
          const active = idx === selectedTrackIdx;
          const Icon = item.roleIcon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`hero-track-tab-${item.id}`}
              aria-selected={active}
              aria-controls={`hero-track-panel-${item.id}`}
              onClick={() => {
                setSelectedTrackIdx(idx);
                setSelectedTopicIdx(0);
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-white font-semibold text-primary shadow-2xs ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:bg-white/60 hover:text-slate-900',
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.shortName}</span>
            </button>
          );
        })}
      </div>

      {/* Topic nodes blueprint */}
      <div
        id={`hero-track-panel-${track.id}`}
        role="tabpanel"
        aria-labelledby={`hero-track-tab-${track.id}`}
        className="mt-4 grid gap-2 sm:grid-cols-2"
      >
        {track.topics.map((topic, idx) => {
          const active = idx === selectedTopicIdx;
          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => setSelectedTopicIdx(idx)}
              aria-pressed={active}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'border-primary/45 bg-primary/[0.04] ring-1 ring-primary/20'
                  : 'border-slate-200/85 bg-white hover:border-slate-300 hover:bg-slate-50/60',
              )}
            >
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white">
                <TopicTechBadge tech={topic.tech} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-slate-900">
                  {topic.title}
                </span>
                <span
                  className={cn(
                    'mt-1.5 inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium',
                    TIER_BADGE_CLASS[topic.tier],
                  )}
                >
                  {topic.tierLabel}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Active topic inspector */}
      <div className="mt-3.5 rounded-xl border border-slate-200/85 bg-slate-50/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">{activeTopic.title}</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <ExternalLink className="size-3" aria-hidden="true" />
            {activeTopic.sourceLabel}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{activeTopic.summary}</p>
      </div>

      {/* Footer link */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        <span className="text-slate-500">Chọn từng chủ đề để xem cấu trúc tri thức</span>
        <Link
          href={`/roadmaps/${track.slug}`}
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          Mở lộ trình {track.shortName}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
