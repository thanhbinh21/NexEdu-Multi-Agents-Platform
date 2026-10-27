'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Code2,
  Container,
  Database,
  GitBranch,
  Server,
  Sparkles,
} from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { TechIcon } from '@/components/ui/tech-icon';

interface RoadmapTech {
  name: string;
  tech?: string;
}

interface RoadmapMilestone {
  step: string;
  phaseLabel: string;
  importance: 'Khởi đầu' | 'Required' | 'Recommended' | 'Thực chiến' | 'Optional';
  title: string;
  focus: string;
  topics: RoadmapTech[];
  node: { x: number; y: number };
}

interface RoadmapBranch {
  title: string;
  tag: string;
  focus: string;
  topics: RoadmapTech[];
  node: { x: number; y: number };
}

interface LivingTrack {
  id: string;
  slug: string;
  title: string;
  shortName: string;
  roleIcon: typeof Server;
  accentColor: string;
  milestones: RoadmapMilestone[];
  branch: RoadmapBranch;
}

const LIVING_TRACKS: LivingTrack[] = [
  {
    id: 'backend',
    slug: 'backend',
    title: 'Lập trình viên Backend',
    shortName: 'Backend',
    roleIcon: Server,
    accentColor: '#2563eb',
    milestones: [
      {
        step: '01',
        phaseLabel: 'Mục tiêu',
        importance: 'Khởi đầu',
        title: 'Mạng & Giao thức REST',
        focus: 'Hiểu vòng đời HTTP Request, HTTP/2 và kiến trúc Client-Server',
        topics: [{ name: 'Client-Server' }, { name: 'HTTP & REST' }],
        node: { x: 60, y: 80 },
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        importance: 'Required',
        title: 'Hệ điều hành & Mã nguồn',
        focus: 'Làm chủ Git branching, Linux shell và cấu trúc dữ liệu cơ bản',
        topics: [
          { name: 'Git', tech: 'git' },
          { name: 'Linux', tech: 'linux' },
          { name: 'Data Struct' },
        ],
        node: { x: 210, y: 145 },
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        importance: 'Recommended',
        title: 'Java, Spring Boot & SQL',
        focus: 'Xây dựng REST API doanh nghiệp, tối ưu SQL và Transaction',
        topics: [
          { name: 'Java', tech: 'java' },
          { name: 'Spring Boot', tech: 'spring-boot' },
          { name: 'PostgreSQL', tech: 'postgresql' },
        ],
        node: { x: 370, y: 85 },
      },
      {
        step: '04',
        phaseLabel: 'Đạt chuẩn',
        importance: 'Thực chiến',
        title: 'Docker & Kiểm chứng năng lực',
        focus: 'Đóng gói container, kiểm thử tự động và bài đánh giá năng lực',
        topics: [
          { name: 'Docker', tech: 'docker' },
          { name: 'CI/CD' },
          { name: 'Checkpoint' },
        ],
        node: { x: 510, y: 175 },
      },
    ],
    branch: {
      title: 'Tối ưu Cache & Message Queue',
      tag: 'Optional',
      focus: 'Xử lý tải cao với Redis và phân tán message qua Apache Kafka',
      topics: [
        { name: 'Redis', tech: 'redis' },
        { name: 'Apache Kafka' },
      ],
      node: { x: 350, y: 235 },
    },
  },
  {
    id: 'frontend',
    slug: 'frontend',
    title: 'Lập trình viên Frontend',
    shortName: 'Frontend',
    roleIcon: Code2,
    accentColor: '#7c3aed',
    milestones: [
      {
        step: '01',
        phaseLabel: 'Mục tiêu',
        importance: 'Khởi đầu',
        title: 'Nguyên lý Render & Web Semantics',
        focus: 'Cơ chế DOM/CSSOM của trình duyệt và chuẩn Web Accessibility',
        topics: [{ name: 'DOM & CSSOM' }, { name: 'HTML5 Semantic' }],
        node: { x: 60, y: 80 },
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        importance: 'Required',
        title: 'JavaScript ES6+, Modern CSS & Git',
        focus: 'Lập trình bất đồng bộ, Flexbox, CSS Grid và quản lý mã nguồn',
        topics: [
          { name: 'JavaScript' },
          { name: 'CSS Grid' },
          { name: 'Git', tech: 'git' },
        ],
        node: { x: 210, y: 145 },
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        importance: 'Recommended',
        title: 'React 19, TypeScript & Quản lý State',
        focus: 'Phát triển Component tái sử dụng, static typing và Server Actions',
        topics: [
          { name: 'React 19', tech: 'react' },
          { name: 'TypeScript' },
          { name: 'Tailwind CSS' },
        ],
        node: { x: 370, y: 85 },
      },
      {
        step: '04',
        phaseLabel: 'Đạt chuẩn',
        importance: 'Thực chiến',
        title: 'Kiểm thử, Web Vitals & Đóng gói',
        focus: 'Tối ưu hiệu năng LCP/CLS, viết E2E test và bài kiểm chứng năng lực',
        topics: [
          { name: 'Playwright' },
          { name: 'Web Vitals' },
          { name: 'Checkpoint' },
        ],
        node: { x: 510, y: 175 },
      },
    ],
    branch: {
      title: 'Fullstack Next.js & Server Components',
      tag: 'Optional',
      focus: 'Xây dựng ứng dụng kết hợp SSR, Streaming và API route tối ưu',
      topics: [
        { name: 'Next.js' },
        { name: 'Docker', tech: 'docker' },
      ],
      node: { x: 350, y: 235 },
    },
  },
  {
    id: 'devops',
    slug: 'devops',
    title: 'Kỹ sư DevOps & Cloud',
    shortName: 'DevOps',
    roleIcon: Container,
    accentColor: '#0284c7',
    milestones: [
      {
        step: '01',
        phaseLabel: 'Mục tiêu',
        importance: 'Khởi đầu',
        title: 'Văn hóa DevOps & Vòng đời CI/CD',
        focus: 'Hệ thống tin cậy, quy chuẩn SLA/SLO và luồng phát hành tự động',
        topics: [{ name: 'DevOps Culture' }, { name: 'CI/CD' }],
        node: { x: 60, y: 80 },
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        importance: 'Required',
        title: 'Linux SysAdmin & Tự động hóa Bash',
        focus: 'Quản trị hệ điều hành Linux, mạng TCP/IP và script tự động hóa',
        topics: [
          { name: 'Linux', tech: 'linux' },
          { name: 'Networking' },
          { name: 'Bash Script' },
        ],
        node: { x: 210, y: 145 },
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        importance: 'Recommended',
        title: 'Docker, Kubernetes & Infrastructure as Code',
        focus: 'Đóng gói multi-stage, điều phối cụm K8s và cấu hình Terraform',
        topics: [
          { name: 'Docker', tech: 'docker' },
          { name: 'Kubernetes' },
          { name: 'Terraform' },
        ],
        node: { x: 370, y: 85 },
      },
      {
        step: '04',
        phaseLabel: 'Đạt chuẩn',
        importance: 'Thực chiến',
        title: 'Giám sát Prometheus & Đánh giá năng lực',
        focus: 'Thu thập Metrics/Logs, phản ứng sự cố và bài đánh giá năng lực',
        topics: [
          { name: 'Prometheus' },
          { name: 'Grafana' },
          { name: 'Checkpoint' },
        ],
        node: { x: 510, y: 175 },
      },
    ],
    branch: {
      title: 'DevSecOps & Cloud Governance',
      tag: 'Optional',
      focus: 'Quản lý secret bằng HashiCorp Vault và bảo mật hạ tầng đám mây',
      topics: [
        { name: 'Vault' },
        { name: 'AWS Cloud' },
      ],
      node: { x: 350, y: 235 },
    },
  },
  {
    id: 'ai-ml-engineer',
    slug: 'ai-ml-engineer',
    title: 'Kỹ sư AI & Machine Learning',
    shortName: 'AI / ML',
    roleIcon: Sparkles,
    accentColor: '#d97706',
    milestones: [
      {
        step: '01',
        phaseLabel: 'Mục tiêu',
        importance: 'Khởi đầu',
        title: 'Toán học nền tảng & Bài toán AI',
        focus: 'Xác suất thống kê, đại số tuyến tính và phân loại bài toán học máy',
        topics: [{ name: 'Xác suất' }, { name: 'Đại số' }],
        node: { x: 60, y: 80 },
      },
      {
        step: '02',
        phaseLabel: 'Cốt lõi',
        importance: 'Required',
        title: 'Python, Xử lý dữ liệu & SQL',
        focus: 'Lập trình Python chuyên sâu, thư viện NumPy/Pandas và truy vấn CSDL',
        topics: [
          { name: 'Python', tech: 'python' },
          { name: 'SQL', tech: 'sql' },
          { name: 'Pandas' },
        ],
        node: { x: 210, y: 145 },
      },
      {
        step: '03',
        phaseLabel: 'Chuyên môn',
        importance: 'Recommended',
        title: 'Machine Learning & Deep Learning',
        focus: 'Huấn luyện mạng nơ-ron, đánh giá sai số và tối ưu mô hình',
        topics: [
          { name: 'PyTorch' },
          { name: 'Deep Learning' },
        ],
        node: { x: 370, y: 85 },
      },
      {
        step: '04',
        phaseLabel: 'Đạt chuẩn',
        importance: 'Thực chiến',
        title: 'Ứng dụng LLM, RAG & Đóng gói Docker',
        focus: 'Xây dựng hệ thống RAG thông minh, đóng gói service và kiểm chứng',
        topics: [
          { name: 'LLM & RAG' },
          { name: 'Docker', tech: 'docker' },
          { name: 'Checkpoint' },
        ],
        node: { x: 510, y: 175 },
      },
    ],
    branch: {
      title: 'MLOps Pipeline & Vector Search',
      tag: 'Optional',
      focus: 'Tự động hóa huấn luyện mô hình và lập chỉ mục tìm kiếm ngữ nghĩa',
      topics: [
        { name: 'Vector DB' },
        { name: 'MLOps' },
      ],
      node: { x: 350, y: 235 },
    },
  },
];

function renderTechMiniBadge(tech?: string) {
  if (!tech) return null;
  if (tech === 'sql') {
    return <Database className="size-3.5 shrink-0 text-indigo-600" aria-hidden="true" />;
  }
  return <TechIcon technology={tech} size={14} className="shrink-0" />;
}

export function HeroLivingRoadmap() {
  const shouldReduceMotion = useReducedMotion();
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [activeMilestoneIndex, setActiveMilestoneIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<number | null>(null);

  const currentTrack = LIVING_TRACKS[selectedTrackIndex] ?? LIVING_TRACKS[0];
  const activeMilestone = currentTrack.milestones[activeMilestoneIndex] ?? currentTrack.milestones[0];

  // Auto-cycle through milestones: 0 -> 1 -> 2 -> 3 -> 0 every 4s
  useEffect(() => {
    if (isPaused || shouldReduceMotion) return;

    const timer = setInterval(() => {
      setActiveMilestoneIndex((prev) => (prev + 1) % currentTrack.milestones.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [currentTrack.milestones.length, isPaused, shouldReduceMotion]);

  const handleTrackChange = useCallback((index: number) => {
    setSelectedTrackIndex(index);
    setActiveMilestoneIndex(0);
  }, []);

  const handleStepClick = useCallback((index: number) => {
    setActiveMilestoneIndex(index);
  }, []);

  const m = currentTrack.milestones;
  const branch = currentTrack.branch;

  // SVG curved paths connecting roadmap nodes
  const path1to2 = `M ${m[0].node.x} ${m[0].node.y} C 120 80, 150 145, ${m[1].node.x} ${m[1].node.y}`;
  const path2to3 = `M ${m[1].node.x} ${m[1].node.y} C 270 145, 310 85, ${m[2].node.x} ${m[2].node.y}`;
  const path3to4 = `M ${m[2].node.x} ${m[2].node.y} C 430 85, 450 175, ${m[3].node.x} ${m[3].node.y}`;
  const path2toBranch = `M ${m[1].node.x} ${m[1].node.y} C 260 145, 290 235, ${branch.node.x} ${branch.node.y}`;
  const pathBranchTo4 = `M ${branch.node.x} ${branch.node.y} C 410 235, 450 175, ${m[3].node.x} ${m[3].node.y}`;

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        setIsPaused(false);
        setHoveredNode(null);
      }}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative flex flex-col gap-3 rounded-3xl border border-white/90 bg-white/70 p-4 shadow-2xl shadow-blue-900/10 backdrop-blur-2xl transition-all sm:p-5"
      aria-label="Sơ đồ Living Roadmap tương tác"
    >
      {/* Top Floating Track Selector Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Chọn định hướng công nghệ"
          className="flex flex-wrap gap-1.5"
        >
          {LIVING_TRACKS.map((track, idx) => {
            const isSelected = idx === selectedTrackIndex;
            const RoleIcon = track.roleIcon;
            return (
              <button
                key={track.id}
                role="tab"
                type="button"
                id={`hero-tab-${track.id}`}
                aria-selected={isSelected}
                aria-controls={`hero-panel-${track.id}`}
                onClick={() => handleTrackChange(idx)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isSelected
                    ? 'bg-primary text-white shadow-md shadow-primary/25 font-bold'
                    : 'border border-border/70 bg-white/80 text-muted-foreground hover:bg-white hover:text-foreground'
                }`}
              >
                <RoleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{track.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Live motion status badge */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/80 bg-emerald-50/80 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-800">
            <span
              className={`inline-block size-1.5 rounded-full bg-emerald-500 ${
                !isPaused ? 'motion-safe:animate-pulse' : ''
              }`}
              aria-hidden="true"
            />
            {isPaused ? 'Tạm dừng xem' : 'Living Flow'}
          </span>
        </div>
      </div>

      {/* Living Roadmap Expansive Vector Canvas */}
      <div
        id={`hero-panel-${currentTrack.id}`}
        role="tabpanel"
        aria-labelledby={`hero-tab-${currentTrack.id}`}
        className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-b from-white/95 via-blue-50/20 to-white/90 p-2 shadow-inner"
      >
        <svg
          viewBox="0 0 580 300"
          className="h-auto w-full select-none"
          aria-label={`Sơ đồ phân nhánh kỹ năng cho ${currentTrack.title}`}
        >
          <defs>
            {/* Luminous Glowing Active Gradient */}
            <linearGradient id="living-active-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2563eb" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>

            {/* Subtle Drop Shadow for Nodes */}
            <filter id="living-node-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity="0.16" floodColor="#1e3a8a" />
            </filter>

            {/* Glowing Aura for Active Node */}
            <filter id="living-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Blueprint Coordinate Grid */}
          <g opacity="0.12" stroke="#2563eb" strokeWidth="0.5" strokeDasharray="4 4">
            <line x1="0" y1="80" x2="580" y2="80" />
            <line x1="0" y1="145" x2="580" y2="145" />
            <line x1="0" y1="235" x2="580" y2="235" />
            <line x1="140" y1="0" x2="140" y2="300" />
            <line x1="290" y1="0" x2="290" y2="300" />
            <line x1="440" y1="0" x2="440" y2="300" />
          </g>

          {/* Base Inactive Tracks */}
          <g fill="none" stroke="rgba(37, 99, 235, 0.15)" strokeWidth="3.5" strokeLinecap="round">
            <path d={path1to2} />
            <path d={path2to3} />
            <path d={path3to4} />
            <path d={path2toBranch} strokeDasharray="5 5" />
            <path d={pathBranchTo4} strokeDasharray="5 5" />
          </g>

          {/* Active Flowing Gradient Splines */}
          <g fill="none" strokeLinecap="round">
            {/* Step 1 to 2 */}
            <path
              d={path1to2}
              stroke="url(#living-active-grad)"
              strokeWidth={activeMilestoneIndex >= 1 ? 4 : 2.5}
              strokeOpacity={activeMilestoneIndex >= 1 ? 0.95 : 0.35}
            />
            {/* Energy Pulse 1 -> 2 */}
            <path
              d={path1to2}
              stroke="#60a5fa"
              strokeWidth="4"
              strokeDasharray="8 16"
              className={activeMilestoneIndex >= 0 ? 'motion-safe:animate-pipeline-flow' : 'opacity-0'}
            />

            {/* Step 2 to 3 */}
            <path
              d={path2to3}
              stroke="url(#living-active-grad)"
              strokeWidth={activeMilestoneIndex >= 2 ? 4 : 2.5}
              strokeOpacity={activeMilestoneIndex >= 2 ? 0.95 : 0.35}
            />
            {/* Energy Pulse 2 -> 3 */}
            <path
              d={path2to3}
              stroke="#818cf8"
              strokeWidth="4"
              strokeDasharray="8 16"
              className={activeMilestoneIndex >= 1 ? 'motion-safe:animate-pipeline-flow' : 'opacity-0'}
            />

            {/* Step 3 to 4 */}
            <path
              d={path3to4}
              stroke="url(#living-active-grad)"
              strokeWidth={activeMilestoneIndex >= 3 ? 4 : 2.5}
              strokeOpacity={activeMilestoneIndex >= 3 ? 0.95 : 0.35}
            />
            {/* Energy Pulse 3 -> 4 */}
            <path
              d={path3to4}
              stroke="#34d399"
              strokeWidth="4"
              strokeDasharray="8 16"
              className={activeMilestoneIndex >= 2 ? 'motion-safe:animate-pipeline-flow' : 'opacity-0'}
            />

            {/* Optional Branch Splines */}
            <path
              d={path2toBranch}
              stroke="#d97706"
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeOpacity="0.6"
            />
            <path
              d={pathBranchTo4}
              stroke="#d97706"
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeOpacity="0.6"
            />
          </g>

          {/* Branch Node Tag (Optional Skill Branch) */}
          <g transform={`translate(${branch.node.x}, ${branch.node.y})`}>
            <rect
              x="-75"
              y="-18"
              width="150"
              height="36"
              rx="18"
              fill="#ffffff"
              stroke="#f59e0b"
              strokeWidth="1.5"
              filter="url(#living-node-shadow)"
            />
            <circle cx="-56" cy="0" r="5" fill="#f59e0b" />
            <text
              x="-44"
              y="4"
              fontSize="10.5"
              fontWeight="700"
              fill="#92400e"
            >
              Nhánh: {branch.title}
            </text>
          </g>

          {/* 4 Interactive Milestone Nodes */}
          {m.map((milestone, idx) => {
            const isActive = idx === activeMilestoneIndex;
            const isCompleted = idx < activeMilestoneIndex;
            const isHovered = hoveredNode === idx;
            const x = milestone.node.x;
            const y = milestone.node.y;

            return (
              <g
                key={milestone.step}
                tabIndex={0}
                role="button"
                aria-label={`Mốc ${milestone.step}: ${milestone.title}`}
                onClick={() => handleStepClick(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleStepClick(idx);
                  }
                }}
                onMouseEnter={() => setHoveredNode(idx)}
                onMouseLeave={() => setHoveredNode(null)}
                className="cursor-pointer transition-transform focus:outline-none"
              >
                {/* Outer Breathing Pulse Halo */}
                {isActive && (
                  <circle
                    cx={x}
                    cy={y}
                    r="30"
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2"
                    strokeOpacity="0.4"
                    className="motion-safe:animate-pulse-ring"
                  />
                )}

                {/* Node Outer Ring */}
                <circle
                  cx={x}
                  cy={y}
                  r={isActive || isHovered ? 24 : 21}
                  fill="#ffffff"
                  stroke={
                    isActive
                      ? '#2563eb'
                      : isCompleted
                        ? '#059669'
                        : 'rgba(148, 163, 184, 0.7)'
                  }
                  strokeWidth={isActive ? 3.5 : 2}
                  filter="url(#living-node-shadow)"
                  className="transition-all duration-300"
                />

                {/* Inner Core Circle */}
                <circle
                  cx={x}
                  cy={y}
                  r={isActive ? 16 : 14}
                  fill={
                    isActive
                      ? '#2563eb'
                      : isCompleted
                        ? '#ecfdf5'
                        : '#f8fafc'
                  }
                  className="transition-colors duration-300"
                />

                {/* Node Center Label (Checkmark or Number) */}
                {isCompleted ? (
                  <text
                    x={x}
                    y={y + 4.5}
                    textAnchor="middle"
                    fill="#059669"
                    fontSize="13"
                    fontWeight="900"
                  >
                    ✓
                  </text>
                ) : (
                  <text
                    x={x}
                    y={y + 4.5}
                    textAnchor="middle"
                    fill={isActive ? '#ffffff' : '#64748b'}
                    fontSize="12"
                    fontFamily="monospace"
                    fontWeight="800"
                  >
                    {milestone.step}
                  </text>
                )}

                {/* Milestone Node Phase Pill */}
                <g transform={`translate(${x}, ${y + (idx % 2 === 0 ? 36 : -36)})`}>
                  <rect
                    x="-55"
                    y="-12"
                    width="110"
                    height="24"
                    rx="12"
                    fill={isActive ? '#1e3a8a' : '#ffffff'}
                    stroke={isActive ? '#2563eb' : 'rgba(203, 213, 225, 0.9)'}
                    strokeWidth="1.2"
                    filter="url(#living-node-shadow)"
                  />
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill={isActive ? '#ffffff' : '#1e293b'}
                    fontSize="10.5"
                    fontWeight="700"
                  >
                    {milestone.step}. {milestone.phaseLabel}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>

        {/* Legend strip overlay on canvas bottom */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-100/70 bg-white/75 px-3 py-1.5 text-[11px] text-muted-foreground backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 font-medium text-foreground/80">
              <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
              Tuyến chính (Trunk)
            </span>
            <span className="flex items-center gap-1 font-medium text-foreground/80">
              <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
              Nhánh mở rộng (Branch)
            </span>
          </div>
          <span className="text-[10.5px] text-muted-foreground">Nhấp vào node để xem nội dung</span>
        </div>
      </div>

      {/* Integrated Milestone Insight Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-blue-50/80 via-white/95 to-indigo-50/60 p-3.5 shadow-sm">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex size-5.5 items-center justify-center rounded-lg bg-primary font-mono text-[10.5px] font-bold text-white shadow-xs">
              {activeMilestone.step}
            </span>
            <span className="text-xs font-bold text-foreground truncate">
              {activeMilestone.title}
            </span>
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                activeMilestone.importance === 'Required'
                  ? 'border border-blue-300 bg-blue-100/90 text-blue-900'
                  : activeMilestone.importance === 'Recommended'
                    ? 'border border-indigo-300 bg-indigo-100/90 text-indigo-900'
                    : 'border border-emerald-300 bg-emerald-100/90 text-emerald-900'
              }`}
            >
              {activeMilestone.importance}
            </span>
          </div>

          <p className="text-[11.5px] text-muted-foreground leading-normal line-clamp-1">
            {activeMilestone.focus}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {activeMilestone.topics.map((topic) => (
              <span
                key={topic.name}
                className="inline-flex items-center gap-1 rounded-md border border-primary/20 bg-white/90 px-1.5 py-0.5 text-[10.5px] font-medium text-primary shadow-2xs"
              >
                {renderTechMiniBadge(topic.tech)}
                <span>{topic.name}</span>
              </span>
            ))}
          </div>
        </div>

        <Link
          href={`/roadmaps/${currentTrack.slug}`}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-primary/25 hover:bg-primary/90 hover:shadow-primary/35 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Khám phá {currentTrack.shortName}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
