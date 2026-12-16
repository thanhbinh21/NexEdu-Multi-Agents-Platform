import type { ComponentType, SVGProps } from 'react';
import {
  Braces,
  CheckCircle2,
  Code2,
  Compass,
  Container,
  Cpu,
  Database,
  GitBranch,
  Globe,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { TechIcon } from '@/components/ui/tech-icon';
import {
  ROLE_ROADMAP_ICONS,
  SEMANTIC_SKILL_ICONS,
  getCanonicalTechnologyKey,
} from '@/lib/technology-icons';

export type TechDomain =
  | 'backend'
  | 'frontend'
  | 'devops'
  | 'database'
  | 'security'
  | 'networking'
  | 'language'
  | 'ai-ml'
  | 'architecture'
  | 'testing'
  | 'foundations';

export interface TechThemeConfig {
  domain: TechDomain;
  domainLabel: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  cardStyles: string;
  cardActiveStyles: string;
  badgeStyles: string;
  iconStyles: string;
  accentStroke: string;
  glowColor: string;
}

export function getTechTheme(itemId: string, title?: string, context?: string): TechThemeConfig {
  const normalized = `${itemId} ${title ?? ''} ${context ?? ''}`.toLowerCase();
  const tokens: string[] = normalized.match(/[a-z0-9]+/g) ?? [];
  const has = (...terms: string[]) => terms.some((term) => {
    const words: string[] = term.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    if (words.length === 1) return tokens.includes(words[0]);
    return tokens.some((_, index) => words.every((word, offset) => tokens[index + offset] === word));
  });
  const networking = has('network', 'http', 'https', 'api', 'dns', 'rest', 'socket', 'tcp');

  // AI & Machine Learning
  if (
    has('ai', 'ml', 'machine-learning', 'deep-learning', 'neural', 'llm', 'rag', 'statistics')
  ) {
    return {
      domain: 'ai-ml',
      domainLabel: 'Trí tuệ Nhân tạo & ML',
      icon: Sparkles,
      cardStyles: 'border-purple-200/90 bg-gradient-to-br from-purple-50/60 via-card/90 to-card hover:border-purple-400',
      cardActiveStyles: 'ring-purple-500 border-purple-500 bg-purple-50/40 shadow-purple-500/10',
      badgeStyles: 'border-purple-300 bg-purple-100/80 text-purple-900',
      iconStyles: 'bg-purple-100 text-purple-700 border border-purple-200',
      accentStroke: '#9333ea',
      glowColor: 'rgba(147, 51, 234, 0.15)',
    };
  }

  // Database, SQL, Cache
  if (
    !networking && has('sql', 'nosql', 'database', 'relational', 'transaction', 'query', 'cache', 'data-modeling', 'postgres', 'mysql', 'indexing')
  ) {
    return {
      domain: 'database',
      domainLabel: 'Cơ sở Dữ liệu & Lưu trữ',
      icon: Database,
      cardStyles: 'border-indigo-200/90 bg-gradient-to-br from-indigo-50/60 via-card/90 to-card hover:border-indigo-400',
      cardActiveStyles: 'ring-indigo-500 border-indigo-500 bg-indigo-50/40 shadow-indigo-500/10',
      badgeStyles: 'border-indigo-300 bg-indigo-100/80 text-indigo-900',
      iconStyles: 'bg-indigo-100 text-indigo-700 border border-indigo-200',
      accentStroke: '#4f46e5',
      glowColor: 'rgba(79, 70, 229, 0.15)',
    };
  }

  // DevOps, Container, Cloud, CI/CD, Linux, Docker, K8s
  if (
    has('docker', 'container', 'kubernetes', 'devops', 'cicd', 'pipeline', 'cloud', 'linux', 'deployment')
  ) {
    return {
      domain: 'devops',
      domainLabel: 'DevOps & Triển khai',
      icon: Container,
      cardStyles: 'border-sky-200/90 bg-gradient-to-br from-sky-50/60 via-card/90 to-card hover:border-sky-400',
      cardActiveStyles: 'ring-sky-500 border-sky-500 bg-sky-50/40 shadow-sky-500/10',
      badgeStyles: 'border-sky-300 bg-sky-100/80 text-sky-900',
      iconStyles: 'bg-sky-100 text-sky-700 border border-sky-200',
      accentStroke: '#0284c7',
      glowColor: 'rgba(2, 132, 199, 0.15)',
    };
  }

  // Security, Identity, Auth, Cryptography
  if (
    has('security', 'auth', 'authentication', 'authorization', 'tls', 'certificate', 'permission', 'jwt', 'injection')
  ) {
    return {
      domain: 'security',
      domainLabel: 'Bảo mật & Quyền truy cập',
      icon: ShieldCheck,
      cardStyles: 'border-amber-200/90 bg-gradient-to-br from-amber-50/60 via-card/90 to-card hover:border-amber-400',
      cardActiveStyles: 'ring-amber-500 border-amber-500 bg-amber-50/40 shadow-amber-500/10',
      badgeStyles: 'border-amber-300 bg-amber-100/80 text-amber-950',
      iconStyles: 'bg-amber-100 text-amber-800 border border-amber-200',
      accentStroke: '#d97706',
      glowColor: 'rgba(217, 119, 6, 0.15)',
    };
  }

  // Networking, HTTP, API Protocols, Webhook
  if (networking) {
    return {
      domain: 'networking',
      domainLabel: 'Mạng & Giao thức API',
      icon: Globe,
      cardStyles: 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/60 via-card/90 to-card hover:border-emerald-400',
      cardActiveStyles: 'ring-emerald-500 border-emerald-500 bg-emerald-50/40 shadow-emerald-500/10',
      badgeStyles: 'border-emerald-300 bg-emerald-100/80 text-emerald-950',
      iconStyles: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
      accentStroke: '#059669',
      glowColor: 'rgba(5, 150, 105, 0.15)',
    };
  }

  // Frontend, UI, React, Vue, CSS, DOM, Web
  if (
    has('frontend', 'react', 'vue', 'angular', 'css', 'dom', 'browser', 'component')
  ) {
    return {
      domain: 'frontend',
      domainLabel: 'Giao diện & Ứng dụng Web',
      icon: Code2,
      cardStyles: 'border-teal-200/90 bg-gradient-to-br from-teal-50/60 via-card/90 to-card hover:border-teal-400',
      cardActiveStyles: 'ring-teal-500 border-teal-500 bg-teal-50/40 shadow-teal-500/10',
      badgeStyles: 'border-teal-300 bg-teal-100/80 text-teal-950',
      iconStyles: 'bg-teal-100 text-teal-800 border border-teal-200',
      accentStroke: '#0d9488',
      glowColor: 'rgba(13, 148, 136, 0.15)',
    };
  }

  // Testing & QA
  if (
    has('testing', 'qa', 'junit', 'test', 'tests', 'debugging')
  ) {
    return {
      domain: 'testing',
      domainLabel: 'Kiểm thử & Đảm bảo Chất lượng',
      icon: CheckCircle2,
      cardStyles: 'border-green-200/90 bg-gradient-to-br from-green-50/60 via-card/90 to-card hover:border-green-400',
      cardActiveStyles: 'ring-green-500 border-green-500 bg-green-50/40 shadow-green-500/10',
      badgeStyles: 'border-green-300 bg-green-100/80 text-green-950',
      iconStyles: 'bg-green-100 text-green-800 border border-green-200',
      accentStroke: '#16a34a',
      glowColor: 'rgba(22, 163, 74, 0.15)',
    };
  }

  // Programming Languages & Runtimes (Java, Python, JS, TS, Go, Rust, C#)
  if (
    has('java', 'python', 'javascript', 'typescript', 'spring', 'nodejs', 'golang', 'rust')
  ) {
    return {
      domain: 'language',
      domainLabel: 'Ngôn ngữ & Nền tảng Runtime',
      icon: Braces,
      cardStyles: 'border-blue-200/90 bg-gradient-to-br from-blue-50/60 via-card/90 to-card hover:border-blue-400',
      cardActiveStyles: 'ring-blue-500 border-blue-500 bg-blue-50/40 shadow-blue-500/10',
      badgeStyles: 'border-blue-300 bg-blue-100/80 text-blue-900',
      iconStyles: 'bg-blue-100 text-blue-800 border border-blue-200',
      accentStroke: '#2563eb',
      glowColor: 'rgba(37, 99, 235, 0.15)',
    };
  }

  // Distributed Architecture & System Design
  if (
    has('distributed', 'microservices', 'observability', 'architecture', 'queue', 'background')
  ) {
    return {
      domain: 'architecture',
      domainLabel: 'Kiến trúc & Hệ thống Phân tán',
      icon: Cpu,
      cardStyles: 'border-violet-200/90 bg-gradient-to-br from-violet-50/60 via-card/90 to-card hover:border-violet-400',
      cardActiveStyles: 'ring-violet-500 border-violet-500 bg-violet-50/40 shadow-violet-500/10',
      badgeStyles: 'border-violet-300 bg-violet-100/80 text-violet-950',
      iconStyles: 'bg-violet-100 text-violet-800 border border-violet-200',
      accentStroke: '#7c3aed',
      glowColor: 'rgba(124, 58, 237, 0.15)',
    };
  }

  // Git & Version Control
  if (has('git', 'github', 'gitlab', 'version-control')) {
    return {
      domain: 'foundations',
      domainLabel: 'Quản lý Phiên bản & Cộng tác',
      icon: GitBranch,
      cardStyles: 'border-orange-200/90 bg-gradient-to-br from-orange-50/60 via-card/90 to-card hover:border-orange-400',
      cardActiveStyles: 'ring-orange-500 border-orange-500 bg-orange-50/40 shadow-orange-500/10',
      badgeStyles: 'border-orange-300 bg-orange-100/80 text-orange-950',
      iconStyles: 'bg-orange-100 text-orange-800 border border-orange-200',
      accentStroke: '#ea580c',
      glowColor: 'rgba(234, 88, 12, 0.15)',
    };
  }

  // General Core Foundations
  return {
    domain: 'foundations',
    domainLabel: 'Nền tảng Kỹ thuật',
    icon: Terminal,
    cardStyles: 'border-slate-200/90 bg-gradient-to-br from-slate-50/60 via-card/90 to-card hover:border-slate-400',
    cardActiveStyles: 'ring-primary border-primary bg-primary/5 shadow-primary/10',
    badgeStyles: 'border-slate-300 bg-slate-100 text-slate-800',
    iconStyles: 'bg-slate-100 text-slate-700 border border-slate-200',
    accentStroke: '#0284c7',
    glowColor: 'rgba(2, 132, 199, 0.15)',
  };
}

export interface RoadmapKindThemeConfig {
  colorName: string;
  badgeClass: string;
  accentGrad: string;
  borderClass: string;
  quarterCircleBg: string;
  ringColor: string;
  accentHex: string;
  icon: ComponentType<{ size?: number | string; className?: string; [key: string]: unknown }>;
}

export type TechRoadmapIconProps = {
  size?: number | string;
  className?: string;
  [key: string]: unknown;
};

const techIconComponentCache = new Map<string, ComponentType<TechRoadmapIconProps>>();

function getTechRoadmapIcon(canonicalKey: string): ComponentType<TechRoadmapIconProps> {
  const existing = techIconComponentCache.get(canonicalKey);
  if (existing) return existing;

  const Comp = function TechRoadmapIcon({
    size,
    className,
    ...props
  }: TechRoadmapIconProps) {
    return <TechIcon technology={canonicalKey} size={size} className={className} {...props} />;
  };
  Comp.displayName = `TechRoadmapIcon(${canonicalKey})`;
  techIconComponentCache.set(canonicalKey, Comp);
  return Comp;
}

const DEFAULT_ROLE_THEME_BASE = {
  colorName: 'blue',
  badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
  accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
  borderClass: 'border-blue-200/80 hover:border-blue-500/60',
  quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.2) 0%, rgba(37,99,235,0.05) 60%, transparent 100%)',
  ringColor: 'rgba(37,99,235,0.25)',
  accentHex: '#2563EB',
};

const DEFAULT_SKILL_THEME_BASE = {
  colorName: 'indigo',
  badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  accentGrad: 'from-primary/10 via-primary/5 to-transparent',
  borderClass: 'border-border/80 hover:border-primary/50',
  quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.2) 0%, rgba(79,70,229,0.05) 60%, transparent 100%)',
  ringColor: 'rgba(79,70,229,0.25)',
  accentHex: '#4F46E5',
};

const TECH_KIND_THEMES: Record<
  string,
  Omit<RoadmapKindThemeConfig, 'icon'>
> = {
  docker: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(36,150,237,0.25) 0%, rgba(36,150,237,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(36,150,237,0.3)',
    accentHex: '#2496ED',
  },
  'git-github': {
    colorName: 'orange',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
    borderClass: 'border-orange-200/80 hover:border-orange-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(240,80,50,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(240,80,50,0.3)',
    accentHex: '#F05032',
  },
  java: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.25) 0%, rgba(231,111,0,0.12) 60%, transparent 100%)',
    ringColor: 'rgba(37,99,235,0.3)',
    accentHex: '#2563EB',
  },
  javascript: {
    colorName: 'amber',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
    accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
    borderClass: 'border-amber-200/80 hover:border-amber-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(247,223,30,0.3) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(245,158,11,0.3)',
    accentHex: '#EAB308',
  },
  typescript: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(49,120,198,0.25) 0%, rgba(49,120,198,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(49,120,198,0.3)',
    accentHex: '#3178C6',
  },
  react: {
    colorName: 'teal',
    badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
    accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
    borderClass: 'border-teal-200/80 hover:border-teal-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(97,218,251,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(97,218,251,0.35)',
    accentHex: '#61DAFB',
  },
  python: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(55,118,171,0.25) 0%, rgba(255,212,59,0.12) 60%, transparent 100%)',
    ringColor: 'rgba(55,118,171,0.3)',
    accentHex: '#3776AB',
  },
  'spring-boot': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(109,179,63,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(109,179,63,0.3)',
    accentHex: '#6DB33F',
  },
  kubernetes: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(50,108,229,0.25) 0%, rgba(50,108,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(50,108,229,0.3)',
    accentHex: '#326CE5',
  },
  nodejs: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(51,153,51,0.25) 0%, rgba(51,153,51,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(51,153,51,0.3)',
    accentHex: '#339933',
  },
  linux: {
    colorName: 'amber',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
    accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
    borderClass: 'border-amber-200/80 hover:border-amber-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(252,198,36,0.25) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(252,198,36,0.3)',
    accentHex: '#FCC624',
  },
  postgresql: {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(51,103,145,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(51,103,145,0.3)',
    accentHex: '#336791',
  },
  mysql: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(0,117,143,0.25) 0%, rgba(0,117,143,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(0,117,143,0.3)',
    accentHex: '#00758F',
  },
  mongodb: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(71,162,72,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(71,162,72,0.3)',
    accentHex: '#47A248',
  },
  redis: {
    colorName: 'rose',
    badgeClass: 'bg-rose-50 text-rose-950 border-rose-200',
    accentGrad: 'from-rose-600/10 via-rose-500/5 to-transparent',
    borderClass: 'border-rose-200/80 hover:border-rose-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(220,56,45,0.25) 0%, rgba(225,29,72,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(220,56,45,0.3)',
    accentHex: '#DC382D',
  },
  nextjs: {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(0,0,0,0.2) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(0,0,0,0.25)',
    accentHex: '#000000',
  },
  nestjs: {
    colorName: 'rose',
    badgeClass: 'bg-rose-50 text-rose-950 border-rose-200',
    accentGrad: 'from-rose-600/10 via-rose-500/5 to-transparent',
    borderClass: 'border-rose-200/80 hover:border-rose-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(224,35,78,0.25) 0%, rgba(225,29,72,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(224,35,78,0.3)',
    accentHex: '#E0234E',
  },
  vue: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,192,141,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,192,141,0.3)',
    accentHex: '#4FC08D',
  },
  angular: {
    colorName: 'rose',
    badgeClass: 'bg-rose-50 text-rose-950 border-rose-200',
    accentGrad: 'from-rose-600/10 via-rose-500/5 to-transparent',
    borderClass: 'border-rose-200/80 hover:border-rose-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(221,0,49,0.25) 0%, rgba(225,29,72,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(221,0,49,0.3)',
    accentHex: '#DD0031',
  },
  tailwind: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(6,182,212,0.25) 0%, rgba(6,182,212,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(6,182,212,0.3)',
    accentHex: '#06B6D4',
  },
  golang: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(0,173,216,0.25) 0%, rgba(0,173,216,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(0,173,216,0.3)',
    accentHex: '#00ADD8',
  },
  rust: {
    colorName: 'orange',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
    borderClass: 'border-orange-200/80 hover:border-orange-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(222,165,132,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(222,165,132,0.3)',
    accentHex: '#DEA584',
  },
  cpp: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(0,89,156,0.25) 0%, rgba(37,99,235,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(0,89,156,0.3)',
    accentHex: '#00599C',
  },
  csharp: {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(81,43,212,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(81,43,212,0.3)',
    accentHex: '#512BD4',
  },
  'aspnet-core': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(81,43,212,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(81,43,212,0.3)',
    accentHex: '#512BD4',
  },
  html: {
    colorName: 'orange',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
    borderClass: 'border-orange-200/80 hover:border-orange-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(227,79,38,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(227,79,38,0.3)',
    accentHex: '#E34F26',
  },
  css: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(21,114,182,0.25) 0%, rgba(37,99,235,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(21,114,182,0.3)',
    accentHex: '#1572B6',
  },
  graphql: {
    colorName: 'pink',
    badgeClass: 'bg-pink-50 text-pink-950 border-pink-200',
    accentGrad: 'from-pink-600/10 via-pink-500/5 to-transparent',
    borderClass: 'border-pink-200/80 hover:border-pink-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(225,0,152,0.25) 0%, rgba(236,72,153,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(225,0,152,0.3)',
    accentHex: '#E10098',
  },
  fastapi: {
    colorName: 'teal',
    badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
    accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
    borderClass: 'border-teal-200/80 hover:border-teal-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(0,150,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(0,150,136,0.3)',
    accentHex: '#009688',
  },
  django: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(9,46,32,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(9,46,32,0.3)',
    accentHex: '#092E20',
  },
  'apache-kafka': {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(35,31,32,0.25) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(35,31,32,0.3)',
    accentHex: '#231F20',
  },
  'apache-spark': {
    colorName: 'orange',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
    borderClass: 'border-orange-200/80 hover:border-orange-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(226,90,28,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(226,90,28,0.3)',
    accentHex: '#E25A1C',
  },
  aws: {
    colorName: 'amber',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
    accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
    borderClass: 'border-amber-200/80 hover:border-amber-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(255,153,0,0.25) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(255,153,0,0.3)',
    accentHex: '#FF9900',
  },
  terraform: {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(132,79,186,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(132,79,186,0.3)',
    accentHex: '#844FBA',
  },
  ansible: {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(238,0,0,0.25) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(238,0,0,0.3)',
    accentHex: '#EE0000',
  },
  bash: {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(78,170,37,0.25) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(78,170,37,0.3)',
    accentHex: '#4EAA25',
  },
  'deep-learning-pytorch': {
    colorName: 'orange',
    badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
    accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
    borderClass: 'border-orange-200/80 hover:border-orange-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(238,76,44,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(238,76,44,0.3)',
    accentHex: '#EE4C2C',
  },
};

const SEMANTIC_SKILL_THEMES: Record<
  string,
  Omit<RoadmapKindThemeConfig, 'icon'>
> = {
  sql: {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'data-warehousing': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  cicd: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(2,132,199,0.3)',
    accentHex: '#0284C7',
  },
  'machine-learning': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(147,51,234,0.3)',
    accentHex: '#9333EA',
  },
  'rag-systems': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(147,51,234,0.3)',
    accentHex: '#9333EA',
  },
  microservices: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.25) 0%, rgba(37,99,235,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(37,99,235,0.3)',
    accentHex: '#2563EB',
  },
  networking: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(13,148,136,0.3)',
    accentHex: '#0D9488',
  },
  'system-design': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
};

const ROLE_THEMES: Record<
  string,
  Omit<RoadmapKindThemeConfig, 'icon'>
> = {
  backend: {
    colorName: 'blue',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
    borderClass: 'border-blue-200/80 hover:border-blue-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.25) 0%, rgba(37,99,235,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(37,99,235,0.3)',
    accentHex: '#2563EB',
  },
  frontend: {
    colorName: 'teal',
    badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
    accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
    borderClass: 'border-teal-200/80 hover:border-teal-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(13,148,136,0.3)',
    accentHex: '#0D9488',
  },
  'frontend-react': {
    colorName: 'teal',
    badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
    accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
    borderClass: 'border-teal-200/80 hover:border-teal-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(13,148,136,0.3)',
    accentHex: '#0D9488',
  },
  'frontend-vue': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(5,150,105,0.25) 0%, rgba(5,150,105,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(5,150,105,0.3)',
    accentHex: '#059669',
  },
  'full-stack': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(99,102,241,0.25) 0%, rgba(99,102,241,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(99,102,241,0.3)',
    accentHex: '#6366F1',
  },
  devops: {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(2,132,199,0.3)',
    accentHex: '#0284C7',
  },
  'sre-engineer': {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(2,132,199,0.3)',
    accentHex: '#0284C7',
  },
  'cloud-engineer': {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(2,132,199,0.3)',
    accentHex: '#0284C7',
  },
  'cloud-engineer-aws': {
    colorName: 'sky',
    badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
    accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
    borderClass: 'border-sky-200/80 hover:border-sky-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(2,132,199,0.3)',
    accentHex: '#0284C7',
  },
  'cloud-engineer-multicloud': {
    colorName: 'cyan',
    badgeClass: 'bg-cyan-50 text-cyan-950 border-cyan-200',
    accentGrad: 'from-cyan-600/10 via-cyan-500/5 to-transparent',
    borderClass: 'border-cyan-200/80 hover:border-cyan-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(8,145,178,0.25) 0%, rgba(8,145,178,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(8,145,178,0.3)',
    accentHex: '#0891B2',
  },
  'ai-ml-engineer': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(147,51,234,0.3)',
    accentHex: '#9333EA',
  },
  'mlops-engineer': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(147,51,234,0.3)',
    accentHex: '#9333EA',
  },
  'data-engineer': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'database-administrator': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'data-analyst': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'bi-analyst': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'mobile-developer': {
    colorName: 'purple',
    badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
    accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
    borderClass: 'border-purple-200/80 hover:border-purple-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(124,58,237,0.25) 0%, rgba(124,58,237,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(124,58,237,0.3)',
    accentHex: '#7C3AED',
  },
  'android-developer': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(16,185,129,0.3)',
    accentHex: '#10B981',
  },
  'ios-developer': {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(100,116,139,0.25) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(100,116,139,0.3)',
    accentHex: '#64748B',
  },
  qa: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(16,185,129,0.3)',
    accentHex: '#10B981',
  },
  'security-engineer': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(16,185,129,0.3)',
    accentHex: '#10B981',
  },
  devsecops: {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(16,185,129,0.3)',
    accentHex: '#10B981',
  },
  'ai-red-teaming': {
    colorName: 'rose',
    badgeClass: 'bg-rose-50 text-rose-950 border-rose-200',
    accentGrad: 'from-rose-600/10 via-rose-500/5 to-transparent',
    borderClass: 'border-rose-200/80 hover:border-rose-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(225,29,72,0.25) 0%, rgba(225,29,72,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(225,29,72,0.3)',
    accentHex: '#E11D48',
  },
  'system-architect': {
    colorName: 'indigo',
    badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
    accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
    borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(79,70,229,0.3)',
    accentHex: '#4F46E5',
  },
  'network-engineer': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(13,148,136,0.3)',
    accentHex: '#0D9488',
  },
  'api-designer': {
    colorName: 'emerald',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
    borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(13,148,136,0.3)',
    accentHex: '#0D9488',
  },
  'blockchain-developer': {
    colorName: 'amber',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
    accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
    borderClass: 'border-amber-200/80 hover:border-amber-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(217,119,6,0.25) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(217,119,6,0.3)',
    accentHex: '#D97706',
  },
  'embedded-systems': {
    colorName: 'slate',
    badgeClass: 'bg-slate-50 text-slate-950 border-slate-200',
    accentGrad: 'from-slate-600/10 via-slate-500/5 to-transparent',
    borderClass: 'border-slate-200/80 hover:border-slate-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(71,85,105,0.25) 0%, rgba(100,116,139,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(71,85,105,0.3)',
    accentHex: '#475569',
  },
  'game-developer': {
    colorName: 'rose',
    badgeClass: 'bg-rose-50 text-rose-950 border-rose-200',
    accentGrad: 'from-rose-600/10 via-rose-500/5 to-transparent',
    borderClass: 'border-rose-200/80 hover:border-rose-500/60',
    quarterCircleBg: 'radial-gradient(circle, rgba(225,29,72,0.25) 0%, rgba(225,29,72,0.08) 60%, transparent 100%)',
    ringColor: 'rgba(225,29,72,0.3)',
    accentHex: '#E11D48',
  },
};

const ROLE_TECHNOLOGIES: Record<string, string> = {
  'frontend-react': 'react',
  'frontend-vue': 'vue',
};

export function getRoadmapKindTheme(slug: string, kind: 'ROLE_BASED' | 'SKILL_BASED'): RoadmapKindThemeConfig {
  const s = slug.toLowerCase().trim();

  // 1. Role Roadmaps (exact role mapping takes precedence over passed kind fallback)
  if (ROLE_ROADMAP_ICONS[s]) {
    const technology = ROLE_TECHNOLOGIES[s];
    const icon = technology ? getTechRoadmapIcon(technology) : ROLE_ROADMAP_ICONS[s];
    const themeBase = ROLE_THEMES[s] ?? DEFAULT_ROLE_THEME_BASE;
    return {
      ...themeBase,
      icon,
    };
  }

  // 2. Semantic General Skills (Lucide icons, NOT brand logos)
  if (SEMANTIC_SKILL_ICONS[s]) {
    const icon = SEMANTIC_SKILL_ICONS[s];
    const themeBase = SEMANTIC_SKILL_THEMES[s] ?? DEFAULT_SKILL_THEME_BASE;
    return {
      ...themeBase,
      icon,
    };
  }

  // 3. Technology Skill Roadmaps (canonical Iconify SVG icons)
  const canonicalTech = getCanonicalTechnologyKey(s);
  if (canonicalTech) {
    const icon = getTechRoadmapIcon(canonicalTech);
    const themeBase = TECH_KIND_THEMES[canonicalTech] ?? DEFAULT_SKILL_THEME_BASE;
    return {
      ...themeBase,
      icon,
    };
  }

  // 4. Fallback for unknown slugs
  const isRole = kind === 'ROLE_BASED';
  return {
    ...(isRole ? DEFAULT_ROLE_THEME_BASE : DEFAULT_SKILL_THEME_BASE),
    icon: isRole ? Compass : Layers,
  };
}
