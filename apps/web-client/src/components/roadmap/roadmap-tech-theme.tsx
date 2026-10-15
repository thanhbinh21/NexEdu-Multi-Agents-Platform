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
  Network,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  AiBrainIcon,
  BackendRoleIcon,
  DataRoleIcon,
  DevopsRoleIcon,
  DockerIcon,
  FrontendRoleIcon,
  FullStackRoleIcon,
  GitIcon,
  JavaIcon,
  JavaScriptIcon,
  KubernetesIcon,
  LinuxIcon,
  NetworkingIcon,
  NodeJsIcon,
  PostgresIcon,
  PythonIcon,
  QaRoleIcon,
  ReactIcon,
  SpringBootIcon,
  TypeScriptIcon,
} from './tech-icons';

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

  // AI & Machine Learning
  if (
    normalized.includes('ai') ||
    normalized.includes('machine-learning') ||
    normalized.includes('deep-learning') ||
    normalized.includes('neural') ||
    normalized.includes('llm') ||
    normalized.includes('rag') ||
    normalized.includes('statistics')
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
    normalized.includes('sql') ||
    normalized.includes('database') ||
    normalized.includes('relational') ||
    normalized.includes('transaction') ||
    normalized.includes('query') ||
    normalized.includes('cache') ||
    normalized.includes('data-modeling') ||
    normalized.includes('postgres') ||
    normalized.includes('mysql') ||
    normalized.includes('indexing')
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
    normalized.includes('docker') ||
    normalized.includes('container') ||
    normalized.includes('kubernetes') ||
    normalized.includes('devops') ||
    normalized.includes('cicd') ||
    normalized.includes('pipeline') ||
    normalized.includes('cloud') ||
    normalized.includes('linux') ||
    normalized.includes('deployment')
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
    normalized.includes('security') ||
    normalized.includes('auth') ||
    normalized.includes('tls') ||
    normalized.includes('certificate') ||
    normalized.includes('permission') ||
    normalized.includes('jwt') ||
    normalized.includes('injection')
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
  if (
    normalized.includes('network') ||
    normalized.includes('http') ||
    normalized.includes('api') ||
    normalized.includes('dns') ||
    normalized.includes('rest') ||
    normalized.includes('socket') ||
    normalized.includes('tcp')
  ) {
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
    normalized.includes('frontend') ||
    normalized.includes('react') ||
    normalized.includes('vue') ||
    normalized.includes('angular') ||
    normalized.includes('css') ||
    normalized.includes('dom') ||
    normalized.includes('browser') ||
    normalized.includes('component')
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
    normalized.includes('testing') ||
    normalized.includes('qa') ||
    normalized.includes('junit') ||
    normalized.includes('test') ||
    normalized.includes('debugging')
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
    normalized.includes('java') ||
    normalized.includes('python') ||
    normalized.includes('javascript') ||
    normalized.includes('typescript') ||
    normalized.includes('spring') ||
    normalized.includes('nodejs') ||
    normalized.includes('golang') ||
    normalized.includes('rust')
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
    normalized.includes('distributed') ||
    normalized.includes('microservices') ||
    normalized.includes('observability') ||
    normalized.includes('architecture') ||
    normalized.includes('queue') ||
    normalized.includes('background')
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
  if (normalized.includes('git') || normalized.includes('version-control')) {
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

export function getRoadmapKindTheme(slug: string, kind: 'ROLE_BASED' | 'SKILL_BASED') {
  const s = slug.toLowerCase();
  if (s.includes('docker')) {
    return {
      colorName: 'sky',
      badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
      accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
      borderClass: 'border-sky-200/80 hover:border-sky-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(36,150,237,0.25) 0%, rgba(36,150,237,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(36,150,237,0.3)',
      accentHex: '#2496ED',
      icon: DockerIcon,
    };
  }
  if (s.includes('git')) {
    return {
      colorName: 'orange',
      badgeClass: 'bg-orange-50 text-orange-950 border-orange-200',
      accentGrad: 'from-orange-600/10 via-orange-500/5 to-transparent',
      borderClass: 'border-orange-200/80 hover:border-orange-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(240,80,50,0.25) 0%, rgba(240,80,50,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(240,80,50,0.3)',
      accentHex: '#F05032',
      icon: GitIcon,
    };
  }
  if (s.includes('java') && !s.includes('javascript')) {
    return {
      colorName: 'blue',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
      accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
      borderClass: 'border-blue-200/80 hover:border-blue-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.25) 0%, rgba(231,111,0,0.12) 60%, transparent 100%)',
      ringColor: 'rgba(37,99,235,0.3)',
      accentHex: '#2563EB',
      icon: JavaIcon,
    };
  }
  if (s.includes('javascript')) {
    return {
      colorName: 'amber',
      badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
      accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
      borderClass: 'border-amber-200/80 hover:border-amber-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(247,223,30,0.3) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(245,158,11,0.3)',
      accentHex: '#EAB308',
      icon: JavaScriptIcon,
    };
  }
  if (s.includes('typescript')) {
    return {
      colorName: 'blue',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
      accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
      borderClass: 'border-blue-200/80 hover:border-blue-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(49,120,198,0.25) 0%, rgba(49,120,198,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(49,120,198,0.3)',
      accentHex: '#3178C6',
      icon: TypeScriptIcon,
    };
  }
  if (s.includes('react')) {
    return {
      colorName: 'teal',
      badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
      accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
      borderClass: 'border-teal-200/80 hover:border-teal-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(97,218,251,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(97,218,251,0.35)',
      accentHex: '#61DAFB',
      icon: ReactIcon,
    };
  }
  if (s.includes('python')) {
    return {
      colorName: 'blue',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
      accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
      borderClass: 'border-blue-200/80 hover:border-blue-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(55,118,171,0.25) 0%, rgba(255,212,59,0.12) 60%, transparent 100%)',
      ringColor: 'rgba(55,118,171,0.3)',
      accentHex: '#3776AB',
      icon: PythonIcon,
    };
  }
  if (s.includes('spring')) {
    return {
      colorName: 'emerald',
      badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
      accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
      borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(109,179,63,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(109,179,63,0.3)',
      accentHex: '#6DB33F',
      icon: SpringBootIcon,
    };
  }
  if (s.includes('kubernetes')) {
    return {
      colorName: 'blue',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
      accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
      borderClass: 'border-blue-200/80 hover:border-blue-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(50,108,229,0.25) 0%, rgba(50,108,229,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(50,108,229,0.3)',
      accentHex: '#326CE5',
      icon: KubernetesIcon,
    };
  }
  if (s.includes('nodejs') || s.includes('node')) {
    return {
      colorName: 'emerald',
      badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
      accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
      borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(51,153,51,0.25) 0%, rgba(51,153,51,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(51,153,51,0.3)',
      accentHex: '#339933',
      icon: NodeJsIcon,
    };
  }
  if (s.includes('linux')) {
    return {
      colorName: 'amber',
      badgeClass: 'bg-amber-50 text-amber-950 border-amber-200',
      accentGrad: 'from-amber-600/10 via-amber-500/5 to-transparent',
      borderClass: 'border-amber-200/80 hover:border-amber-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(252,198,36,0.25) 0%, rgba(245,158,11,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(252,198,36,0.3)',
      accentHex: '#FCC624',
      icon: LinuxIcon,
    };
  }
  if (s.includes('backend')) {
    return {
      colorName: 'blue',
      badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
      accentGrad: 'from-blue-600/10 via-blue-500/5 to-transparent',
      borderClass: 'border-blue-200/80 hover:border-blue-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.25) 0%, rgba(37,99,235,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(37,99,235,0.3)',
      accentHex: '#2563EB',
      icon: BackendRoleIcon,
    };
  }
  if (s.includes('frontend')) {
    return {
      colorName: 'teal',
      badgeClass: 'bg-teal-50 text-teal-950 border-teal-200',
      accentGrad: 'from-teal-600/10 via-teal-500/5 to-transparent',
      borderClass: 'border-teal-200/80 hover:border-teal-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(13,148,136,0.3)',
      accentHex: '#0D9488',
      icon: FrontendRoleIcon,
    };
  }
  if (s.includes('full-stack')) {
    return {
      colorName: 'indigo',
      badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
      accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
      borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(99,102,241,0.25) 0%, rgba(99,102,241,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(99,102,241,0.3)',
      accentHex: '#6366F1',
      icon: FullStackRoleIcon,
    };
  }
  if (s.includes('devops')) {
    return {
      colorName: 'sky',
      badgeClass: 'bg-sky-50 text-sky-950 border-sky-200',
      accentGrad: 'from-sky-600/10 via-sky-500/5 to-transparent',
      borderClass: 'border-sky-200/80 hover:border-sky-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(2,132,199,0.25) 0%, rgba(2,132,199,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(2,132,199,0.3)',
      accentHex: '#0284C7',
      icon: DevopsRoleIcon,
    };
  }
  if (s.includes('qa')) {
    return {
      colorName: 'emerald',
      badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
      accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
      borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(16,185,129,0.25) 0%, rgba(16,185,129,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(16,185,129,0.3)',
      accentHex: '#10B981',
      icon: QaRoleIcon,
    };
  }
  if (s.includes('ai') || s.includes('ml')) {
    return {
      colorName: 'purple',
      badgeClass: 'bg-purple-50 text-purple-950 border-purple-200',
      accentGrad: 'from-purple-600/10 via-purple-500/5 to-transparent',
      borderClass: 'border-purple-200/80 hover:border-purple-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(147,51,234,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(147,51,234,0.3)',
      accentHex: '#9333EA',
      icon: AiBrainIcon,
    };
  }
  if (s.includes('data')) {
    return {
      colorName: 'indigo',
      badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
      accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
      borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(79,70,229,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(79,70,229,0.3)',
      accentHex: '#4F46E5',
      icon: DataRoleIcon,
    };
  }
  if (s.includes('sql') || s.includes('database') || s.includes('postgres')) {
    return {
      colorName: 'indigo',
      badgeClass: 'bg-indigo-50 text-indigo-950 border-indigo-200',
      accentGrad: 'from-indigo-600/10 via-indigo-500/5 to-transparent',
      borderClass: 'border-indigo-200/80 hover:border-indigo-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(51,103,145,0.25) 0%, rgba(79,70,229,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(51,103,145,0.3)',
      accentHex: '#336791',
      icon: PostgresIcon,
    };
  }
  if (s.includes('network')) {
    return {
      colorName: 'emerald',
      badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-200',
      accentGrad: 'from-emerald-600/10 via-emerald-500/5 to-transparent',
      borderClass: 'border-emerald-200/80 hover:border-emerald-500/60',
      quarterCircleBg: 'radial-gradient(circle, rgba(13,148,136,0.25) 0%, rgba(13,148,136,0.08) 60%, transparent 100%)',
      ringColor: 'rgba(13,148,136,0.3)',
      accentHex: '#0D9488',
      icon: NetworkingIcon,
    };
  }
  return {
    colorName: kind === 'ROLE_BASED' ? 'blue' : 'indigo',
    badgeClass: kind === 'ROLE_BASED' ? 'bg-blue-50 text-blue-900 border-blue-200' : 'bg-indigo-50 text-indigo-900 border-indigo-200',
    accentGrad: 'from-primary/10 via-primary/5 to-transparent',
    borderClass: 'border-border/80 hover:border-primary/50',
    quarterCircleBg: 'radial-gradient(circle, rgba(37,99,235,0.2) 0%, rgba(37,99,235,0.05) 60%, transparent 100%)',
    ringColor: 'rgba(37,99,235,0.25)',
    accentHex: '#2563EB',
    icon: kind === 'ROLE_BASED' ? Compass : Layers,
  };
}
