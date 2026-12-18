import { describe, expect, it, vi } from 'vitest';
import {
  AI_RESPONSE_CACHE_TTL_SECONDS,
  AiRequestOptimizerService,
  buildUnifiedSystemAnswer,
  resolveUnifiedSystemIntent,
  type CacheClientLike,
} from '../../src/capabilities/ai-request-optimizer.service.js';

function createMemoryCacheClient(): CacheClientLike & { store: Map<string, { value: string; ttl: number }> } {
  const store = new Map<string, { value: string; ttl: number }>();
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key)?.value ?? null),
    setEx: vi.fn(async (key: string, ttl: number, value: string) => {
      store.set(key, { value, ttl });
      return 'OK';
    }),
  };
}

describe('AiRequestOptimizerService', () => {
  it('describes autonomous combined research without requiring a mode selection', () => {
    const optimizer = new AiRequestOptimizerService(null);
    const greeting = optimizer.matchDeterministicIntent({ agent: 'AGENT_2_RESEARCH', text: 'Xin chào!', actorContext: { authenticated: true } });
    expect(greeting?.text).not.toContain('chọn chế độ');
    const capabilities = optimizer.matchDeterministicIntent({ agent: 'AGENT_2_RESEARCH', text: 'What can you do?', actorContext: { authenticated: true } });
    expect(capabilities?.text).not.toContain('3 research modes');
    expect(capabilities?.text).toContain('Markdown');
  });
  it('matches deterministic intents cleanly with distinct responses per Agent and authenticated context', () => {
    const optimizer = new AiRequestOptimizerService(null);

    const a1Greeting = optimizer.matchDeterministicIntent({
      agent: 'AGENT_1_COMPANION',
      text: 'Xin chào!!!',
      actorContext: { authenticated: true, role: 'LEARNER', activeContextTitle: 'PostgreSQL 16' },
    });
    expect(a1Greeting?.intent).toBe('GREETING');
    expect(a1Greeting?.text).toContain('Trợ lý học tập NexEdu');
    expect(a1Greeting?.text).toContain('PostgreSQL 16');

    const a2Greeting = optimizer.matchDeterministicIntent({
      agent: 'AGENT_2_RESEARCH',
      text: 'Xin chào!',
      actorContext: { authenticated: true, role: 'LEARNER' },
    });
    expect(a2Greeting?.intent).toBe('GREETING');
    expect(a2Greeting?.text).toContain('Nghiên cứu Công nghệ');
    expect(a2Greeting?.text).not.toContain('Agent 2');

    const a1Caps = optimizer.matchDeterministicIntent({
      agent: 'AGENT_1_COMPANION',
      text: 'Bạn có thể làm gì?',
      actorContext: { authenticated: true, role: 'LEARNER' },
    });
    expect(a1Caps?.intent).toBe('CAPABILITIES');
    expect(a1Caps?.text).toContain('/create-roadmap');

    const a2Caps = optimizer.matchDeterministicIntent({
      agent: 'AGENT_2_RESEARCH',
      text: 'What can you do?',
      actorContext: { authenticated: true, role: 'LEARNER' },
    });
    expect(a2Caps?.intent).toBe('CAPABILITIES');
    expect(a2Caps?.language).toBe('en');
    expect(a2Caps?.text).toContain('App Blueprint');

    const platform = optimizer.matchDeterministicIntent({
      agent: 'AGENT_1_COMPANION',
      text: 'NexEdu là gì?',
      actorContext: { authenticated: true, role: 'LEARNER' },
    });
    expect(platform?.intent).toBe('PLATFORM_INFO');
    expect(platform?.text).toContain('Roadmap');

    const userIdReply = optimizer.matchDeterministicIntent({
      agent: 'AGENT_1_COMPANION',
      text: 'Tôi là ai?',
      actorContext: { authenticated: true, role: 'LEARNER' },
    });
    expect(userIdReply?.intent).toBe('USER_IDENTITY');
    expect(userIdReply?.text).toContain('Học viên');
    expect(optimizer.getStats().deterministicHits).toBe(6);
  });

  it('never false-positives on substantive technical questions, slash commands, or code snippets', () => {
    const optimizer = new AiRequestOptimizerService(null);
    const substantivePrompts = [
      'Xin chào, giải thích INNER JOIN và LEFT JOIN trong SQL',
      'Hi, compare PostgreSQL 16 vs SQLite for a web app',
      '/create-roadmap Học SQL từ con số 0',
      'Hello, xem giúp lỗi code ```sql\nSELECT * FROM users;\n```',
      'Bạn có thể giúp mình thiết kế kiến trúc ứng dụng đặt lịch cho phòng khám không?',
    ];
    for (const prompt of substantivePrompts) {
      expect(
        optimizer.matchDeterministicIntent({
          agent: 'AGENT_1_COMPANION',
          text: prompt,
          actorContext: { authenticated: true, role: 'LEARNER' },
        }),
      ).toBeUndefined();
    }
    expect(optimizer.getStats().deterministicHits).toBe(0);
  });

  it('caches and reuses general standalone answers while enforcing versioning, isolation, and Redis-down resilience', async () => {
    const cache = createMemoryCacheClient();
    const optimizer = new AiRequestOptimizerService(cache);

    const eligibleInput = {
      capability: 'companion-text' as const,
      dataPolicy: 'GENERAL',
      query: 'Sự khác nhau giữa INNER JOIN và LEFT JOIN trong SQL là gì?',
      historyLength: 0,
      passagesCount: 0,
      hasContextRefs: false,
      hasResearchContext: false,
      hasImages: false,
    };
    expect(optimizer.isEligibleForSharedCache(eligibleInput)).toBe(true);
    for (const query of ['Explain `Foo` vs `foo`', 'How do I use USER_ID?', 'Explain a@company.test']) {
      expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, query })).toBe(false);
    }
    const key = (version: string) => optimizer.buildCacheKey({ capability: 'companion-text', query: eligibleInput.query,
      profileVersion: version, contentVersion: '1' });
    expect(key('a:b')).not.toBe(key('a/b'));

    // Must reject stateful/grounded/private/volatile contexts from shared cache
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, historyLength: 2 })).toBe(false);
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, passagesCount: 1 })).toBe(false);
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, hasContextRefs: true })).toBe(false);
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, hasResearchContext: true })).toBe(false);
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, dataPolicy: 'OWNER_SCOPED_READ' })).toBe(false);
    expect(optimizer.isEligibleForSharedCache({ ...eligibleInput, mode: 'PRACTICE' })).toBe(false);
    expect(
      optimizer.isEligibleForSharedCache({
        ...eligibleInput,
        query: 'My Roadmap hôm nay còn bao nhiêu bài?',
      }),
    ).toBe(false);

    // Miss before write
    expect(
      await optimizer.getCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-1',
        contentVersion: 'catalog-v1',
      }),
    ).toBeNull();

    // Must not cache INSUFFICIENT_EVIDENCE or GROUNDED or truncated outputs
    expect(
      await optimizer.setCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-1',
        contentVersion: 'catalog-v1',
        answer: {
          groundingStatus: 'INSUFFICIENT_EVIDENCE',
          actionDecision: { kind: 'CHAT' },
          blocks: [{ text: 'Không đủ thông tin.', evidence: 'GENERAL', citationRefs: [] }],
        },
      }),
    ).toBe(false);

    // Valid general answer write + hit on normalized whitespace/punctuation
    expect(
      await optimizer.setCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-1',
        contentVersion: 'catalog-v1',
        answer: {
          groundingStatus: 'GENERAL',
          actionDecision: { kind: 'CHAT' },
          blocks: [{ text: 'INNER JOIN chỉ lấy bản ghi khớp cả hai bảng.', evidence: 'GENERAL', citationRefs: [] }],
        },
      }),
    ).toBe(true);
    expect(cache.setEx).toHaveBeenCalledWith(expect.any(String), AI_RESPONSE_CACHE_TTL_SECONDS, expect.any(String));

    const hit = await optimizer.getCachedCompanionAnswer({
      capability: 'companion-text',
      query: '  sự khác nhau giữa   INNER JOIN và LEFT JOIN trong sql là gì  ',
      profileVersion: 'prof-1',
      contentVersion: 'catalog-v1',
    });
    expect(hit?.blocks[0]?.text).toContain('INNER JOIN');

    // Different profileVersion/contentVersion misses stale entry
    expect(
      await optimizer.getCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-2',
        contentVersion: 'catalog-v1',
      }),
    ).toBeNull();

    // Graceful degradation when Redis fails or is unavailable
    const brokenClient: CacheClientLike = {
      get: vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
      setEx: vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
    };
    const degradedOptimizer = new AiRequestOptimizerService(brokenClient);
    expect(
      await degradedOptimizer.getCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-1',
        contentVersion: 'catalog-v1',
      }),
    ).toBeNull();
    expect(
      await degradedOptimizer.setCachedCompanionAnswer({
        capability: 'companion-text',
        query: eligibleInput.query,
        profileVersion: 'prof-1',
        contentVersion: 'catalog-v1',
        answer: {
          groundingStatus: 'GENERAL',
          actionDecision: { kind: 'CHAT' },
          blocks: [{ text: 'Answer', evidence: 'GENERAL', citationRefs: [] }],
        },
      }),
    ).toBe(false);
    expect(degradedOptimizer.getStats().cacheErrors).toBe(2);
  });

  it('resolves standalone Unified system intents conservatively and builds grounded local answers without leaking secrets', () => {
    expect(resolveUnifiedSystemIntent('Xin chào')).toBe('GREETING');
    expect(resolveUnifiedSystemIntent('helo')).toBe('GREETING');
    expect(resolveUnifiedSystemIntent('Cảm ơn bạn')).toBe('GRATITUDE');
    expect(resolveUnifiedSystemIntent('Tạm biệt nhé')).toBe('FAREWELL');
    expect(resolveUnifiedSystemIntent('Bạn là ai?')).toBe('ASSISTANT_INFO');
    expect(resolveUnifiedSystemIntent('Bạn hỗ trợ gì?')).toBe('CAPABILITIES');
    expect(resolveUnifiedSystemIntent('Bạn dùng model gì?')).toBe('MODEL_INFO');
    expect(resolveUnifiedSystemIntent('Tôi là ai?')).toBe('USER_IDENTITY');
    expect(resolveUnifiedSystemIntent('Bạn nhớ gì về tôi?')).toBe('PROFILE_READ');
    expect(resolveUnifiedSystemIntent('Tôi đang học gì?')).toBe('LEARNING_DATA_READ');

    // Composite / technical / workflow prompts must bypass to Main
    expect(resolveUnifiedSystemIntent('Xin chào, giải thích INNER JOIN trong SQL')).toBeUndefined();
    expect(resolveUnifiedSystemIntent('Tạo lộ trình Backend từ đầu')).toBeUndefined();
    expect(resolveUnifiedSystemIntent('Chào bạn, so sánh Redis và Kafka giúp mình')).toBeUndefined();

    const caps = buildUnifiedSystemAnswer('CAPABILITIES', {
      query: 'Bạn hỗ trợ gì?',
      actor: { authenticated: true, role: 'LEARNER' },
    });
    expect(caps.answer.blocks[0]?.text).not.toContain('/create-roadmap');
    expect(caps.answer.blocks[0]?.text).toContain('Study Coach');

    const model = buildUnifiedSystemAnswer('MODEL_INFO', {
      query: 'Bạn dùng model gì?',
      actor: { authenticated: true, role: 'LEARNER' },
      modelDisclosure: {
        sections: [{ slot: 'PRIMARY', providerId: 'deepseek', modelId: 'deepseek-v4.1-flash', region: 'Global', retention: '30 ngày' }],
      },
    });
    expect(model.answer.blocks[0]?.text).toContain('deepseek-v4.1-flash');
    expect(model.answer.blocks[0]?.text).not.toMatch(/api[_-]?key|baseUrl|secret/iu);

    const profile = buildUnifiedSystemAnswer('PROFILE_READ', {
      query: 'Bạn nhớ gì về tôi?',
      actor: { authenticated: true, role: 'LEARNER' },
      profile: { available: true, activeFields: [{ label: 'Mục tiêu học tập', valueSummary: 'Học Backend' }] },
      memory: ['Ghi nhận AI từ lời tự khai: Mình muốn học SQL.'],
    });
    expect(profile.answer.blocks[0]?.text).toContain('Học Backend');
    expect(profile.answer.blocks[0]?.text).toContain('90 ngày');
    expect(profile.answer.blocks[0]?.text).toContain('Mình muốn học SQL.');
    expect(profile.answer.blocks[0]?.text).toContain('chưa xác minh năng lực');
    expect(profile.answer.blocks[0]?.text).toContain('xóa hội thoại nguồn');
  });
});
