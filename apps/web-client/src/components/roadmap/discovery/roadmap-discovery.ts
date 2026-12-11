import type { Roadmap, RoadmapDataset, RoadmapItem, RoadmapKind } from '@lms/types';

export function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function isWordMatch(text: string, term: string): boolean {
  if (!text || !term) return false;
  const normText = normalizeSearch(text);
  const normTerm = normalizeSearch(term);
  if (normText === normTerm) return true;

  // Split into token words
  const words = normText.split(/[\s,./\-_:;()]+/);
  if (words.includes(normTerm)) return true;

  // For short tokens (e.g. 'java', 'sql', 'git', 'go'), prevent false substring matches (e.g. 'java' matching 'javascript')
  if (normTerm.length <= 4) {
    return words.some((w) => w === normTerm || (w.startsWith(normTerm) && !w.startsWith('javascript')));
  }

  // For longer tokens, allow substring or word match
  return words.some((w) => w.includes(normTerm));
}

function scoreRoadmap(r: Roadmap, terms: string[], itemIds: Set<string>): number {
  if (!terms.length) return 0;
  let score = 0;
  const joinedTerms = terms.join(' ');

  // 1. Exact slug match (highest priority: e.g. /roadmaps/java when searching 'java')
  if (r.slug === joinedTerms) {
    score += 1500;
  } else if (terms.some((t) => t === r.slug)) {
    score += 1000;
  }

  // 2. Exact or word match in title
  const normTitle = normalizeSearch(r.title);
  if (normTitle === joinedTerms) {
    score += 1200;
  } else if (terms.every((t) => isWordMatch(r.title, t))) {
    score += 800;
  }

  // 3. Branches match (e.g. branch backend.java 'Java / Spring Boot / PostgreSQL')
  if (r.branches?.some((b) => terms.some((t) => isWordMatch(b.title, t) || isWordMatch(b.id, t)))) {
    score += 600;
  }

  // 4. Choice sets match
  if (r.choiceSets?.some((c) => terms.some((t) => isWordMatch(c.title, t)))) {
    score += 450;
  }

  // 5. In-scope curriculum topics match
  if (r.scope?.inScope?.some((s) => terms.some((t) => isWordMatch(s, t)))) {
    score += 350;
  }

  // 6. Placed Items match
  const matchingPlacements = r.placements.filter((p) => itemIds.has(p.itemId));
  if (matchingPlacements.length > 0) {
    score += 300 + Math.min(matchingPlacements.length * 15, 150);
  }

  // 7. General description or audience match
  if (terms.every((t) => isWordMatch(r.description, t) || isWordMatch(r.scope?.audience ?? '', t))) {
    score += 150;
  }

  return score;
}

export interface RoadmapDomain {
  id: string;
  label: string;
  description: string;
  slugs: string[];
  suggestedSkills: Array<{ title: string; slug: string }>;
}

export const ROADMAP_DOMAINS: RoadmapDomain[] = [
  {
    id: 'backend',
    label: 'Backend & Hệ thống',
    description: 'Xây dựng API, xử lý dữ liệu, tối ưu hiệu năng và kiến trúc máy chủ.',
    slugs: [
      'backend', 'java', 'spring-boot', 'sql', 'nodejs', 'python', 'networking',
      'apache-kafka', 'aspnet-core', 'csharp', 'django', 'event-driven-architecture', 'fastapi', 'golang',
      'graphql', 'microservices', 'mongodb', 'mysql', 'nestjs', 'network-protocols', 'php', 'postgresql',
      'redis', 'rust', 'system-architect', 'system-design', 'api-designer', 'database-administrator',
      'network-engineer', 'blockchain-developer',
    ],
    suggestedSkills: [
      { title: 'Java', slug: 'java' },
      { title: 'Spring Boot', slug: 'spring-boot' },
      { title: 'SQL', slug: 'sql' },
      { title: 'Docker', slug: 'docker' },
      { title: 'Node.js', slug: 'nodejs' },
      { title: 'Mạng máy tính', slug: 'networking' },
    ],
  },
  {
    id: 'frontend',
    label: 'Frontend & Giao diện',
    description: 'Giao diện tương tác, tối ưu trải nghiệm người dùng và kiến trúc web hiện đại.',
    slugs: ['frontend', 'react', 'typescript', 'javascript', 'angular', 'css', 'html', 'nextjs', 'tailwind', 'vue'],
    suggestedSkills: [
      { title: 'React', slug: 'react' },
      { title: 'TypeScript', slug: 'typescript' },
      { title: 'JavaScript', slug: 'javascript' },
      { title: 'Git và GitHub', slug: 'git-github' },
    ],
  },
  {
    id: 'fullstack',
    label: 'Full Stack Web',
    description: 'Bao quát toàn diện từ giao diện người dùng đến dịch vụ backend và cơ sở dữ liệu.',
    slugs: ['full-stack', 'frontend', 'backend', 'react', 'nodejs', 'sql'],
    suggestedSkills: [
      { title: 'React', slug: 'react' },
      { title: 'Node.js', slug: 'nodejs' },
      { title: 'SQL', slug: 'sql' },
      { title: 'Docker', slug: 'docker' },
      { title: 'Git và GitHub', slug: 'git-github' },
    ],
  },
  {
    id: 'devops',
    label: 'DevOps & Đám mây',
    description: 'Tự động hóa CI/CD, đóng gói container, quản trị cụm và hạ tầng Linux.',
    slugs: [
      'devops', 'docker', 'kubernetes', 'linux', 'git-github', 'ansible', 'aws', 'bash', 'cicd', 'cloud-engineer',
      'cloud-computing', 'devsecops', 'sre-engineer', 'terraform', 'mlops', 'mlops-engineer',
    ],
    suggestedSkills: [
      { title: 'Docker', slug: 'docker' },
      { title: 'Kubernetes', slug: 'kubernetes' },
      { title: 'Linux', slug: 'linux' },
      { title: 'Git và GitHub', slug: 'git-github' },
    ],
  },
  {
    id: 'ai-data',
    label: 'AI & Dữ liệu',
    description: 'Mô hình học máy, mạng nơ-ron, đường ống xử lý dữ liệu và trích xuất tri thức.',
    slugs: [
      'ai-ml-engineer', 'data-engineer', 'python', 'sql', 'apache-spark', 'data-analyst', 'data-engineering',
      'data-warehousing', 'deep-learning-pytorch', 'machine-learning', 'prompt-engineering-llm', 'rag-systems',
      'bi-analyst',
    ],
    suggestedSkills: [
      { title: 'Python', slug: 'python' },
      { title: 'SQL', slug: 'sql' },
      { title: 'Docker', slug: 'docker' },
    ],
  },
  {
    id: 'qa',
    label: 'QA & Kiểm thử',
    description: 'Đảm bảo chất lượng, kiểm thử tự động, tích hợp CI và quy chuẩn phát hành.',
    slugs: ['qa', 'python', 'git-github', 'linux', 'software-testing', 'test-automation-playwright'],
    suggestedSkills: [
      { title: 'Python', slug: 'python' },
      { title: 'Git và GitHub', slug: 'git-github' },
      { title: 'Linux', slug: 'linux' },
    ],
  },
  {
    id: 'security',
    label: 'Bảo mật & Tin cậy',
    description: 'Bảo vệ ứng dụng, dữ liệu và hạ tầng qua thiết kế an toàn, kiểm thử và vận hành.',
    slugs: [
      'security-engineer', 'appsec-owasp', 'cryptography', 'cybersecurity-fundamentals', 'devsecops',
      'blockchain-developer', 'ai-red-teaming',
    ],
    suggestedSkills: [
      { title: 'Kiến thức nền an ninh mạng', slug: 'cybersecurity-fundamentals' },
      { title: 'AppSec & OWASP', slug: 'appsec-owasp' },
      { title: 'Mật mã học', slug: 'cryptography' },
    ],
  },
  {
    id: 'mobile',
    label: 'Mobile, game & nhúng',
    description: 'Phát triển ứng dụng di động, trò chơi và phần mềm cho thiết bị chuyên dụng.',
    slugs: ['mobile-developer', 'android-developer', 'ios-developer', 'react-native', 'embedded-systems', 'game-developer', 'cpp'],
    suggestedSkills: [
      { title: 'Android', slug: 'android-developer' },
      { title: 'iOS', slug: 'ios-developer' },
      { title: 'React Native', slug: 'react-native' },
    ],
  },
];

export function getCleanAudience(roadmap: Roadmap): string {
  const audience = roadmap.scope?.audience?.trim() ?? '';
  const lower = audience.toLowerCase();
  if (
    !audience ||
    (lower.includes('người tự học') &&
      (lower.includes(roadmap.title.toLowerCase()) || lower.includes('prerequisite của roadmap')))
  ) {
    if (roadmap.kind === 'ROLE_BASED') {
      return `Dành cho người học định hướng trở thành ${roadmap.title}, từ nền tảng kiến trúc đến kỹ năng giải quyết bài toán thực tế.`;
    }
    return `Làm chủ chuyên sâu ${roadmap.title}: nguyên lý hoạt động, thực hành chuẩn mực và ứng dụng trong dự án.`;
  }
  return audience;
}

export type RoadmapSort = 'recommended' | 'topics_desc' | 'topics_asc';

export const ROADMAP_SORT_OPTIONS: ReadonlyArray<{ value: RoadmapSort; label: string }> = [
  { value: 'recommended', label: 'Gợi ý phù hợp' },
  { value: 'topics_desc', label: 'Nhiều chủ đề nhất' },
  { value: 'topics_asc', label: 'Ít chủ đề nhất' },
];

export function parseRoadmapSort(value?: string): RoadmapSort {
  if (value === 'topics_desc' || value === 'topics_asc' || value === 'recommended') {
    return value;
  }
  return 'recommended';
}

/** Search only the owner-filtered public snapshot; stable IDs break ties. */
export function searchRoadmaps(
  dataset: RoadmapDataset,
  query: string,
  kind?: RoadmapKind,
  domainId?: string,
  sort: RoadmapSort = 'recommended',
) {
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  const activeDomain = ROADMAP_DOMAINS.find((d) => d.id === domainId);

  const availableRoadmaps = dataset.roadmaps.filter(
    (r) =>
      (!kind || r.kind === kind) &&
      (!activeDomain || activeDomain.slugs.includes(r.slug)) &&
      ['PREVIEW', 'SUPPORTED'].includes(r.status),
  );

  // Match items with tokenized word boundary checking
  const items = dataset.items
    .filter((item) => {
      if (!terms.length) return false;
      return terms.every((term) => {
        const inTitle = isWordMatch(item.title, term);
        const inId = item.id.split(/[\s,./\-_:;()]+/).includes(term);
        const inAliases = (item.aliases ?? []).some((a) => isWordMatch(a, term));
        const inTags = (item.tags ?? []).some((t) => isWordMatch(t, term));
        const inSummary = isWordMatch(item.summary, term);
        return inTitle || inId || inAliases || inTags || inSummary;
      });
    })
    .sort((a, b) => {
      // Prioritize items with exact title matches
      const aExact = terms.some((t) => isWordMatch(a.title, t));
      const bExact = terms.some((t) => isWordMatch(b.title, t));
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      return normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id);
    });

  const itemIds = new Set(items.map((item) => item.id));

  // Build visible items context
  const visibleItems: { item: RoadmapItem; slug: string; roadmapTitle: string }[] = [];
  for (const item of items) {
    const context = availableRoadmaps
      .filter((r) => r.placements.some((p) => p.itemId === item.id))
      .sort(
        (a, b) =>
          Number(b.kind === 'SKILL_BASED') - Number(a.kind === 'SKILL_BASED') || a.slug.localeCompare(b.slug),
      )[0];
    if (context) {
      visibleItems.push({ item, slug: context.slug, roadmapTitle: context.title });
    }
  }

  // Filter and score roadmaps
  const filteredRoadmaps = availableRoadmaps.filter((r) => {
    if (!terms.length) return true;
    return scoreRoadmap(r, terms, itemIds) > 0;
  });

  // Sort roadmaps: explicit topic count or default relevance -> SUPPORTED -> Vietnamese title -> ID
  const sortedRoadmaps = [...filteredRoadmaps].sort((a, b) => {
    if (sort === 'topics_desc') {
      const diff = b.placements.length - a.placements.length;
      if (diff !== 0) return diff;
      return normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id);
    }
    if (sort === 'topics_asc') {
      const diff = a.placements.length - b.placements.length;
      if (diff !== 0) return diff;
      return normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id);
    }

    if (terms.length > 0) {
      const scoreA = scoreRoadmap(a, terms, itemIds);
      const scoreB = scoreRoadmap(b, terms, itemIds);
      if (scoreB !== scoreA) {
        return scoreB - scoreA;
      }
    }
    // Status priority: SUPPORTED before PREVIEW
    if (a.status !== b.status) {
      return a.status === 'SUPPORTED' ? -1 : 1;
    }
    return normalizeSearch(a.title).localeCompare(normalizeSearch(b.title), 'vi') || a.id.localeCompare(b.id);
  });

  // Count metrics for category filter badges
  const totalAvailable = dataset.roadmaps.filter((r) => ['PREVIEW', 'SUPPORTED'].includes(r.status));
  const roleCount = totalAvailable.filter((r) => r.kind === 'ROLE_BASED').length;
  const skillCount = totalAvailable.filter((r) => r.kind === 'SKILL_BASED').length;

  return {
    roadmaps: sortedRoadmaps,
    items: terms.length ? visibleItems : [],
    counts: {
      total: totalAvailable.length,
      role: roleCount,
      skill: skillCount,
      matching: sortedRoadmaps.length,
    },
    activeDomain,
    domains: ROADMAP_DOMAINS.map((dom) => ({
      ...dom,
      count: totalAvailable.filter(
        (r) => (!kind || r.kind === kind) && dom.slugs.includes(r.slug)
      ).length,
    })),
  };
}
