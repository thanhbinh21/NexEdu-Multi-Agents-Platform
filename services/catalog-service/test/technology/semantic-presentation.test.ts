import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  evaluateRelease,
  evaluateReleaseSignificance,
  detectReleaseChannel,
  sanitizeChangeLine,
} from '../../src/modules/technology/pipeline/release-evaluator.js';
import { extractStructuredReadme } from '../../src/modules/technology/pipeline/readme-extractor.js';
import { TechnologyIngestionService } from '../../src/modules/technology/technology-ingestion.service.js';
import { TechnologyController } from '../../src/modules/technology/technology.controller.js';

describe('Technology Radar Semantic Presentation & Significance Tests', () => {
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(fixedNow);
  });
  afterEach(() => vi.useRealTimers());

  // 1. 3 Next.js canary releases liên tiếp -> tối đa 1 feed item (coalescing)
  it('coalesces 3 consecutive Next.js canary releases in the same 24-hour window into at most 1 item', async () => {
    let storedGroupItem: any = null;

    const prismaMock: any = {
      $queryRaw: vi.fn().mockResolvedValue([{ key: 'technology-feed-v1' }]),
      $executeRaw: vi.fn().mockResolvedValue(1),
      technologySource: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 's-nextjs',
            key: 'github-nextjs',
            name: 'Next.js Releases',
            kind: 'GITHUB_RELEASE',
            endpoint: 'https://api.github.com/repos/vercel/next.js/releases',
            enabled: true,
            config: { repository: 'vercel/next.js' },
          },
        ]),
        update: vi.fn(),
      },
      technologyOpportunity: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockImplementation(({ where }) => {
          if (where.releaseGroupKey && storedGroupItem) {
            return Promise.resolve(storedGroupItem);
          }
          return Promise.resolve(null);
        }),
        create: vi.fn().mockImplementation(({ data }) => {
          storedGroupItem = { ...data, id: 'group-uuid' };
          return Promise.resolve(storedGroupItem);
        }),
        update: vi.fn().mockImplementation(({ data }) => {
          storedGroupItem = { ...storedGroupItem, ...data };
          return Promise.resolve(storedGroupItem);
        }),
      },
    };

    const service = new TechnologyIngestionService(prismaMock);

    // Mock response returning 3 consecutive canary releases
    (service as any).fetchAllowed = vi.fn().mockResolvedValue({
      body: JSON.stringify([
        {
          tag_name: 'v16.4.0-canary.38',
          name: 'v16.4.0-canary.38',
          html_url: 'https://github.com/vercel/next.js/releases/tag/v16.4.0-canary.38',
          body: '- Update Turbopack cache configuration',
          published_at: '2026-09-24T02:00:00Z',
        },
        {
          tag_name: 'v16.4.0-canary.39',
          name: 'v16.4.0-canary.39',
          html_url: 'https://github.com/vercel/next.js/releases/tag/v16.4.0-canary.39',
          body: '- Fix Cached Navigations edge case with router cache',
          published_at: '2026-09-24T05:00:00Z',
        },
        {
          tag_name: 'v16.4.0-canary.40',
          name: 'v16.4.0-canary.40',
          html_url: 'https://github.com/vercel/next.js/releases/tag/v16.4.0-canary.40',
          body: '- Refactor internal resolveAlias handling',
          published_at: '2026-09-24T08:00:00Z',
        },
      ]),
    });

    await service.refresh();

    // Only 1 row created in DB
    expect(prismaMock.technologyOpportunity.create).toHaveBeenCalledTimes(1);
    // Subsequent releases updated the group row
    expect(prismaMock.technologyOpportunity.update).toHaveBeenCalled();
    // Aggregated title mentions multiple updates in 24 hours
    expect(storedGroupItem.displayTitle).toContain('3 phiên bản cập nhật');
    expect(storedGroupItem.aggregatedVersions).toHaveLength(3);
  });

  // 2. LOW canary release -> không lên main Radar
  it('filters out LOW significance releases from main Radar feed', async () => {
    const prisma: any = {
      technologyOpportunity: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
    };
    const controller = new TechnologyController(prisma, {} as any);

    const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await controller.list({ query: { tab: 'trending' }, headers: {} } as any, res);

    expect(prisma.technologyOpportunity.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          significance: { not: 'LOW' },
        }),
      }),
    );
  });

  // 3. Security release -> HIGH significance
  it('evaluates security release as HIGH significance', () => {
    const evaluation = evaluateRelease(
      'Express',
      'v4.21.0',
      'Fixes CVE-2026-1234 critical remote code execution vulnerability in body parser.',
    );

    expect(evaluation.releaseChannel).toBe('SECURITY');
    expect(evaluation.significance).toBe('HIGH');
    expect(evaluation.displayTitle).toContain('bảo mật quan trọng');
  });

  // 4. Stable major release -> HIGH significance
  it('evaluates stable major release as HIGH significance', () => {
    const evaluation = evaluateRelease(
      'Node.js',
      'Version 22.0.0 (Current)',
      'Major release featuring V8 12.4, Maglev compiler enabled by default, and WebSocket client support.',
    );

    expect(evaluation.releaseChannel).toBe('STABLE');
    expect(evaluation.significance).toBe('HIGH');
    expect(evaluation.displayTitle).toContain('Node.js 22.0.0');
    expect(evaluation.displayTitle).toContain('Compiler & Bundler');
  });

  // 5. Raw Markdown không xuất hiện trong displaySummary
  it('strips raw Markdown syntax, headers, code blocks and links from displaySummary', () => {
    const rawMarkdown = `
      # Release Overview
      Here is the **bold** highlight and [a link](https://example.com).
      \`\`\`ts
      const code = true;
      \`\`\`
      > Important quote
    `;

    const evaluation = evaluateRelease('TestProject', 'v1.2.3', rawMarkdown);
    expect(evaluation.displaySummary).not.toContain('# Release Overview');
    expect(evaluation.displaySummary).not.toContain('```');
    expect(evaluation.displaySummary).not.toContain('[a link]');
    expect(evaluation.displaySummary).not.toContain('**bold**');
  });

  // 6. Commit hash và PR number không xuất hiện trong displayTitle
  it('ensures commit hashes and PR numbers do not appear in displayTitle or notable changes', () => {
    const rawRelease = `
      - Update Turbopack cache (#98765) by @releaser (a1b2c3d4e5f)
      - Fix Cached Navigations router cache
    `;

    const evaluation = evaluateRelease('Next.js', 'v16.4.0-canary.40', rawRelease);

    expect(evaluation.displayTitle).not.toMatch(/#\d+/);
    expect(evaluation.displayTitle).not.toMatch(/\b[0-9a-f]{7,40}\b/);
    expect(evaluation.displayTitle).not.toContain('@releaser');
    expect(evaluation.displayTitle).toContain('Turbopack');

    // Notable changes should also be clean
    expect(evaluation.notableChanges[0]).not.toContain('#98765');
    expect(evaluation.notableChanges[0]).not.toContain('a1b2c3d4e5f');
    expect(evaluation.notableChanges[0]).not.toContain('@releaser');
  });

  // 7. Semantic title vẫn hoạt động khi AI enrichment disabled
  it('generates rich semantic titles and summaries deterministically when AI is disabled', () => {
    const nodeRelease = evaluateRelease(
      'Node.js',
      "2026-09-23, Version 22.23.3 'Jod' (LTS), @nodejs/releasers",
      '- crypto: update root certificate bundle\n- tls: fix memory leak in socket connection',
    );

    expect(nodeRelease.releaseChannel).toBe('LTS');
    expect(nodeRelease.displayTitle).toContain('Node.js LTS cập nhật Certificate & Crypto');
    expect(nodeRelease.displaySummary).toContain('crypto: update root certificate bundle');
  });

  // 8. Repository hiển thị whatItDoes + velocity thay vì chỉ owner/repo
  it('produces semantic displayTitle with whatItDoes for repositories instead of bare owner/repo', () => {
    const summary = extractStructuredReadme(
      '# Browser Use\n\nFramework giúp AI Agent tương tác và điều khiển trình duyệt web tự động.',
      {
        fullName: 'browser-use/browser-use',
        description: 'framework giúp AI Agent điều khiển trình duyệt',
        starsDelta7d: 12400,
        primaryLanguage: 'Python',
      },
    );

    expect(summary.whatItDoes).toContain('AI Agent');
    expect(summary.whyTrending).toContain('12.400 stars trong 7 ngày');

    // In trending adapter, tagline is joined:
    const repoName = 'browser-use';
    const displayTitle = `${repoName} — ${summary.whatItDoes.slice(0, 80)}`;
    expect(displayTitle).toContain('browser-use — Framework giúp AI Agent');
  });

  it('does not invent use cases or popularity claims when the source has no evidence', () => {
    const summary = extractStructuredReadme(undefined, {
      fullName: 'example/project',
      description: 'A source-described development utility.',
      primaryLanguage: 'TypeScript',
      topics: ['build-tool'],
    });

    expect(summary.useCases).toEqual([]);
    expect(summary.whyTrending).toBe('');
  });
});
