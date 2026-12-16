import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Blocks,
  Boxes,
  Brain,
  BrainCircuit,
  BrainCog,
  ChartNoAxesCombined,
  ChartPie,
  ClipboardCheck,
  Cloud,
  CloudCog,
  Code2,
  Cpu,
  Database,
  DatabaseBackup,
  FileJson,
  FileSearch,
  Gamepad2,
  GitGraph,
  Infinity as InfinityIcon,
  Layers,
  Network,
  Router,
  Server,
  ShieldCheck,
  ShieldHalf,
  Smartphone,
  Warehouse,
  Waypoints,
  Workflow,
} from 'lucide-react';

export interface CanonicalTechnologyConfig {
  id: string;
  name: string;
  color?: string;
}

/**
 * 37 Verified canonical technology icons in selected catalog.
 * Exactly one canonical Iconify ID per technology across NexEdu.
 */
export const CANONICAL_TECHNOLOGY_ICONS: Record<string, CanonicalTechnologyConfig> = {
  angular: { id: 'logos:angular-icon', name: 'Angular' },
  ansible: { id: 'logos:ansible', name: 'Ansible' },
  'apache-kafka': { id: 'simple-icons:apachekafka', name: 'Apache Kafka', color: '#231F20' },
  'apache-spark': { id: 'logos:apache-spark', name: 'Apache Spark' },
  'aspnet-core': { id: 'devicon:dotnetcore', name: 'ASP.NET Core' },
  aws: { id: 'logos:aws', name: 'AWS' },
  bash: { id: 'logos:bash-icon', name: 'Bash' },
  cpp: { id: 'logos:c-plusplus', name: 'C++' },
  csharp: { id: 'logos:c-sharp', name: 'C#' },
  css: { id: 'logos:css-3', name: 'CSS3' },
  'deep-learning-pytorch': { id: 'logos:pytorch-icon', name: 'PyTorch' },
  django: { id: 'logos:django-icon', name: 'Django' },
  docker: { id: 'logos:docker-icon', name: 'Docker' },
  fastapi: { id: 'logos:fastapi-icon', name: 'FastAPI' },
  'git-github': { id: 'logos:git-icon', name: 'Git' },
  golang: { id: 'logos:go', name: 'Go' },
  graphql: { id: 'logos:graphql', name: 'GraphQL' },
  html: { id: 'logos:html-5', name: 'HTML5' },
  java: { id: 'logos:java', name: 'Java' },
  javascript: { id: 'logos:javascript', name: 'JavaScript' },
  kubernetes: { id: 'logos:kubernetes', name: 'Kubernetes' },
  linux: { id: 'logos:linux-tux', name: 'Linux' },
  mongodb: { id: 'logos:mongodb-icon', name: 'MongoDB' },
  mysql: { id: 'logos:mysql', name: 'MySQL' },
  nestjs: { id: 'logos:nestjs', name: 'NestJS' },
  nextjs: { id: 'logos:nextjs-icon', name: 'Next.js' },
  nodejs: { id: 'logos:nodejs-icon', name: 'Node.js' },
  postgresql: { id: 'logos:postgresql', name: 'PostgreSQL' },
  python: { id: 'logos:python', name: 'Python' },
  react: { id: 'logos:react', name: 'React' },
  redis: { id: 'logos:redis', name: 'Redis' },
  rust: { id: 'logos:rust', name: 'Rust' },
  'spring-boot': { id: 'simple-icons:springboot', name: 'Spring Boot', color: '#6DB33F' },
  tailwind: { id: 'logos:tailwindcss-icon', name: 'Tailwind CSS' },
  terraform: { id: 'logos:terraform-icon', name: 'Terraform' },
  typescript: { id: 'logos:typescript-icon', name: 'TypeScript' },
  vue: { id: 'logos:vue', name: 'Vue.js' },
};

/**
 * Exact aliases for Auth, Landing and legacy technology keys.
 */
export const TECHNOLOGY_ALIASES: Record<string, string> = {
  // Java
  'java 21': 'java',
  'java-21': 'java',
  // React
  'react 19': 'react',
  'react-19': 'react',
  // Next.js
  'next.js': 'nextjs',
  'next.js 16': 'nextjs',
  'next-16': 'nextjs',
  // Spring Boot
  spring: 'spring-boot',
  'spring boot': 'spring-boot',
  springboot: 'spring-boot',
  // Kafka
  kafka: 'apache-kafka',
  'apache kafka': 'apache-kafka',
  // PostgreSQL
  postgres: 'postgresql',
  // Redis
  'redis cache': 'redis',
  // AWS
  'aws cloud': 'aws',
  // Git
  git: 'git-github',
  // Go
  go: 'golang',
  // PyTorch
  pytorch: 'deep-learning-pytorch',
  // Kubernetes
  k8s: 'kubernetes',
  // Node.js
  node: 'nodejs',
  'node.js': 'nodejs',
  // Tailwind
  tailwindcss: 'tailwind',
  // TypeScript / JavaScript
  ts: 'typescript',
  js: 'javascript',
  // HTML / CSS / C++ / C# / .NET
  html5: 'html',
  css3: 'css',
  'c++': 'cpp',
  'c#': 'csharp',
  dotnet: 'aspnet-core',
  '.net': 'aspnet-core',
  dotnetcore: 'aspnet-core',
  aspnet: 'aspnet-core',
  spark: 'apache-spark',
};

/**
 * 8 Semantic skill roadmaps (general fields represented by Lucide icons, NOT brand logos).
 */
export const SEMANTIC_SKILL_ICONS: Record<string, LucideIcon> = {
  cicd: GitGraph,
  'data-warehousing': Warehouse,
  'machine-learning': Brain,
  microservices: Boxes,
  networking: Network,
  'rag-systems': FileSearch,
  sql: Database,
  'system-design': Waypoints,
};

/**
 * Semantic role icons, including legacy slugs. Roadmap themes can use a framework logo.
 */
export const ROLE_ROADMAP_ICONS: Record<string, LucideIcon> = {
  backend: Server,
  frontend: Code2,
  'frontend-react': Code2,
  'frontend-vue': Code2,
  'full-stack': Layers,
  devops: InfinityIcon,
  'sre-engineer': Activity,
  'cloud-engineer': Cloud,
  'cloud-engineer-aws': Cloud,
  'cloud-engineer-multicloud': CloudCog,
  'ai-ml-engineer': BrainCircuit,
  'mlops-engineer': BrainCog,
  'data-engineer': Workflow,
  'database-administrator': DatabaseBackup,
  'data-analyst': ChartNoAxesCombined,
  'bi-analyst': ChartPie,
  'mobile-developer': Smartphone,
  'android-developer': Smartphone,
  'ios-developer': Smartphone,
  qa: ClipboardCheck,
  'security-engineer': ShieldCheck,
  devsecops: ShieldHalf,
  'ai-red-teaming': ShieldCheck,
  'system-architect': Blocks,
  'network-engineer': Router,
  'api-designer': FileJson,
  'blockchain-developer': Layers,
  'embedded-systems': Cpu,
  'game-developer': Gamepad2,
};

/**
 * Resolves a raw key/slug into its canonical technology key.
 */
export function getCanonicalTechnologyKey(input: string): string | undefined {
  if (!input) return undefined;
  const normalized = input.trim().toLowerCase();
  if (CANONICAL_TECHNOLOGY_ICONS[normalized]) {
    return normalized;
  }
  const aliased = TECHNOLOGY_ALIASES[normalized];
  if (aliased && CANONICAL_TECHNOLOGY_ICONS[aliased]) {
    return aliased;
  }
  return undefined;
}

/**
 * Returns the verified Iconify ID for a technology key or alias.
 */
export function getTechnologyIconId(key: string): string | undefined {
  const canonical = getCanonicalTechnologyKey(key);
  if (!canonical) return undefined;
  return CANONICAL_TECHNOLOGY_ICONS[canonical]?.id;
}

/**
 * Returns the direct remote SVG URL from Iconify API for a technology key or alias.
 * Appends color parameter for monochrome collections when configured.
 */
export function getTechnologyIconUrl(key: string): string | undefined {
  const canonical = getCanonicalTechnologyKey(key);
  if (!canonical) return undefined;
  const config = CANONICAL_TECHNOLOGY_ICONS[canonical];
  if (!config) return undefined;

  const [prefix, name] = config.id.split(':');
  if (!prefix || !name) return undefined;

  const base = `https://api.iconify.design/${prefix}/${name}.svg`;
  if (config.color) {
    return `${base}?color=${encodeURIComponent(config.color)}`;
  }
  return base;
}

/**
 * Resolves semantic Lucide icon for role or semantic skill roadmaps.
 */
export function getRoadmapSemanticIcon(slug: string): LucideIcon | undefined {
  if (!slug) return undefined;
  const normalized = slug.trim().toLowerCase();
  return ROLE_ROADMAP_ICONS[normalized] ?? SEMANTIC_SKILL_ICONS[normalized];
}
