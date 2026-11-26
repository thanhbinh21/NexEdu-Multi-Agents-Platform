import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { getCacheClient } from '@lms/cache';
import { companionDraftAnswerSchema, type CompanionDraftAnswer } from '@lms/types';

export type OptimizerAgentKind = 'AGENT_1_COMPANION' | 'AGENT_2_RESEARCH';
export type DeterministicIntentKind =
  | 'GREETING'
  | 'IDENTITY'
  | 'CAPABILITIES'
  | 'PLATFORM_INFO'
  | 'USER_IDENTITY'
  | 'GRATITUDE';

export const AI_RESPONSE_CACHE_VERSION = 'v1';
export const AI_RESPONSE_CACHE_TTL_SECONDS = 86_400;

export interface OptimizerActorContext {
  authenticated: boolean;
  role?: string;
  activeContextTitle?: string;
}

export interface DeterministicIntentMatch {
  intent: DeterministicIntentKind;
  language: 'vi' | 'en';
  text: string;
  nextCheck?: string;
  cacheable: false;
}

export interface CacheKeyInput {
  capability: 'companion-text';
  query: string;
  profileVersion: string;
  contentVersion: string;
  language?: 'vi' | 'en';
}

export interface CacheEligibilityInput {
  capability: 'companion-text';
  dataPolicy: string;
  query: string;
  historyLength: number;
  passagesCount: number;
  hasContextRefs: boolean;
  hasResearchContext: boolean;
  hasImages: boolean;
  mode?: string;
  isActionCandidate?: boolean;
  isCatalogLookup?: boolean;
}

export interface CacheClientLike {
  get(key: string): Promise<string | null>;
  setEx(key: string, ttlSeconds: number, value: string): Promise<unknown>;
}

export type OptimizerStats = {
  deterministicHits: number;
  cacheHits: number;
  cacheMisses: number;
  cacheBypasses: number;
  cacheErrors: number;
  cacheWrites: number;
};

type CachePayloadEnvelope = {
  version: string;
  capability: 'companion-text';
  profileVersion: string;
  contentVersion: string;
  language: 'vi' | 'en';
  answer: CompanionDraftAnswer;
};

const MAX_DETERMINISTIC_CHARS = 90;
const MAX_DETERMINISTIC_WORDS = 14;

/** Fold Unicode text into lowercase ASCII for diacritic-insensitive intent comparison. */
export function normalizeIntentText(raw: string): { lower: string; folded: string } {
  const lower = raw
    .normalize('NFKC')
    .toLocaleLowerCase('vi-VN')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  const folded = lower
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/đ/gu, 'd')
    .replace(/\s+/gu, ' ')
    .trim();
  return { lower, folded };
}

/** Normalize query text for exact-match response caching while keeping diacritics and technical tokens intact. */
export function normalizeCacheQuery(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLocaleLowerCase('vi-VN')
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(/[?!.,;:…]+$/gu, '')
    .trim();
}

export function detectQueryLanguage(raw: string): 'vi' | 'en' {
  const lower = raw.normalize('NFKC').toLocaleLowerCase('vi-VN');
  if (/[\u00c0-\u024f\u1e00-\u1eff]/u.test(lower)) return 'vi';
  const { folded } = normalizeIntentText(lower);
  if (
    /\b(?:xin chao|chao|ban|toi|minh|gi|khong|duoc|nhu the nao|lam sao|gioi thieu|cam on|lo trinh|hoc|la gi)\b/u.test(
      folded,
    )
  ) {
    return 'vi';
  }
  if (
    /\b(?:hi|hello|hey|who are you|what is|what can|how can|how do i|help|thanks|thank you|who am i|good morning|good afternoon|good evening)\b/u.test(
      folded,
    )
  ) {
    return 'en';
  }
  return 'vi';
}

const SUBSTANCE_OR_TECH_PATTERN =
  /\b(?:sql|mysql|postgres|postgresql|sqlite|react|nextjs|next|nodejs|node|python|java|javascript|typescript|docker|kubernetes|k8s|api|rest|graphql|jwt|oauth|owasp|wcag|git|github|linux|redis|kafka|prisma|html|css|tailwind|roadmap|lo trinh|so sanh|compare|vs|khac nhau|giai thich|explain|vi du|example|code|bug|loi|tai sao|vi sao|how does|architecture|kien truc|database|co so du lieu|cv|jd|install|cai dat|deploy|trien khai)\b/u;

const PERSONAL_OR_VOLATILE_QUERY_PATTERN =
  /\b(?:my roadmap|roadmap cua toi|lo trinh cua toi|tai khoan|account|ho so|profile|toi la|minh la|hom nay|today|moi nhat|latest|hien tai|current|202[5-9]|tien do|progress|da luu|saved)\b/u;

const GREETING_PHRASES = new Set([
  'hi',
  'hello',
  'hey',
  'helo',
  'yo',
  'alo',
  'chao',
  'xin chao',
  'chao ban',
  'chao tro ly',
  'chao ai',
  'chao ad',
  'chao buoi sang',
  'chao buoi chieu',
  'chao buoi toi',
  'good morning',
  'good afternoon',
  'good evening',
  'hi there',
  'hello there',
  'hi assistant',
  'hello assistant',
]);

const IDENTITY_PHRASES = new Set([
  'ban la ai',
  'ban ten gi',
  'ban ten la gi',
  'ban la tro ly gi',
  'ban la gi',
  'gioi thieu ve ban',
  'gioi thieu ban than',
  'who are you',
  'what is your name',
  'what are you',
  'tell me about yourself',
]);

const CAPABILITIES_PHRASES = new Set([
  'ban co the lam gi',
  'ban lam duoc gi',
  'ban giup duoc gi',
  'ban ho tro gi',
  'ban ho tro duoc gi',
  'ban ho tro toi nhu the nao',
  'ban co the giup gi',
  'ban co the giup gi cho toi',
  'ban co the ho tro gi',
  'lam the nao de su dung',
  'lam the nao de su dung chuc nang nay',
  'huong dan',
  'huong dan su dung',
  'cach su dung',
  'help',
  'what can you do',
  'how can you help',
  'how can you help me',
  'how do i use this',
  'how does this work',
  'how to use',
]);

const PLATFORM_INFO_PHRASES = new Set([
  'nexedu la gi',
  'gioi thieu nexedu',
  'gioi thieu ve nexedu',
  'nexedu hoat dong nhu the nao',
  'what is nexedu',
  'tell me about nexedu',
  'about nexedu',
]);

const USER_IDENTITY_PHRASES = new Set([
  'toi la ai',
  'minh la ai',
  'tai khoan cua toi',
  'thong tin tai khoan cua toi',
  'vai tro cua toi',
  'who am i',
  'what is my role',
  'my account',
  'my role',
]);

const GRATITUDE_PHRASES = new Set([
  'cam on',
  'cam on ban',
  'cam on nhe',
  'cam on nhieu',
  'cam on tro ly',
  'ok cam on',
  'oke cam on',
  'thank you',
  'thanks',
  'thanks a lot',
  'thank you very much',
]);

function roleLabelVi(role?: string): string {
  const normalized = (role ?? '').trim().toUpperCase();
  if (normalized === 'INSTRUCTOR' || normalized === 'CREATOR') return 'Giảng viên';
  if (normalized === 'ADMIN') return 'Quản trị viên';
  return 'Học viên';
}

function roleLabelEn(role?: string): string {
  const normalized = (role ?? '').trim().toUpperCase();
  if (normalized === 'INSTRUCTOR' || normalized === 'CREATOR') return 'Instructor';
  if (normalized === 'ADMIN') return 'Administrator';
  return 'Learner';
}

function formatDeterministicReply(
  agent: OptimizerAgentKind,
  intent: DeterministicIntentKind,
  language: 'vi' | 'en',
  actorContext?: OptimizerActorContext,
): { text: string; nextCheck?: string } {
  const activeCtx = actorContext?.activeContextTitle?.trim();
  const isAgent2 = agent === 'AGENT_2_RESEARCH';

  if (intent === 'USER_IDENTITY') {
    if (!actorContext?.authenticated) {
      return {
        text:
          language === 'en'
            ? 'You are currently browsing as a guest. Sign in at /login so NexEdu can personalize your learning context and save My Roadmaps.'
            : 'Bạn hiện đang xem với tư cách khách. Hãy đăng nhập tại trang Đăng nhập để cá nhân hóa ngữ cảnh học tập và lưu My Roadmap.',
      };
    }
    const roleLabel = language === 'en' ? roleLabelEn(actorContext.role) : roleLabelVi(actorContext.role);
    const contextNote = activeCtx
      ? language === 'en'
        ? ` Active context: “${activeCtx}”.`
        : ` Ngữ cảnh đang mở: “${activeCtx}”.`
      : '';
    return {
      text:
        language === 'en'
          ? `You are signed in to NexEdu as an authenticated ${roleLabel}.${contextNote} You can view and update your personal details in Profile.`
          : `Bạn đang đăng nhập trên NexEdu với vai trò **${roleLabel}** (tài khoản đã xác thực).${contextNote} Bạn có thể xem hoặc cập nhật thông tin cá nhân tại trang **Hồ sơ**.`,
    };
  }

  if (intent === 'GREETING') {
    if (isAgent2) {
      return {
        text:
          language === 'en'
            ? 'Hello! I am NexEdu Technology Research Assistant. Enter a technical question, architecture goal, or comparison topic and I will gather verified official documentation with citations.'
            : 'Xin chào! Mình là Trợ lý Nghiên cứu Công nghệ của NexEdu. Bạn hãy chọn chế độ phân tích và nhập mục tiêu để mình tra cứu tài liệu chính thức, đối chiếu bằng chứng và lập báo cáo có trích dẫn.',
        nextCheck:
          language === 'en'
            ? 'Select a research mode (App Blueprint, Tech Comparison, or Project Skills) and submit your goal.'
            : 'Chọn chế độ Tư vấn xây App, So sánh công nghệ hoặc Kỹ năng dự án rồi nhập mục tiêu cụ thể.',
      };
    }
    return {
      text:
        language === 'en'
          ? `Hello! I am NexEdu Learning Assistant.${activeCtx ? ` We are currently focusing on “${activeCtx}”.` : ''} How can I help you learn or plan your roadmap today?`
          : `Xin chào! Mình là Trợ lý học tập NexEdu.${activeCtx ? ` Hiện mình đang bám theo ngữ cảnh “${activeCtx}”.` : ''} Bạn muốn hỏi kiến thức công nghệ, tìm Skill hay lập My Roadmap hôm nay?`,
    };
  }

  if (intent === 'IDENTITY') {
    if (isAgent2) {
      return {
        text:
          language === 'en'
            ? 'I am NexEdu Technology Research Assistant. I specialize in structured technical research, architecture blueprints, and evidence-backed technology comparisons from official documentation.'
            : 'Mình là **Trợ lý Nghiên cứu Công nghệ NexEdu**, chuyên phân tích bài toán kỹ thuật, lập kiến trúc ứng dụng và so sánh công nghệ dựa trên tài liệu chính thức có trích dẫn rõ ràng.',
        nextCheck:
          language === 'en'
            ? 'Submit a specific technical comparison or app architecture goal to begin.'
            : 'Nhập câu hỏi so sánh công nghệ hoặc bài toán kiến trúc cụ thể để bắt đầu nghiên cứu.',
      };
    }
    return {
      text:
        language === 'en'
          ? 'I am NexEdu Learning Assistant. I help learners understand technology concepts, explore public Skills in the NexEdu Catalog, and build or refine personal My Roadmaps.'
          : 'Mình là **Trợ lý học tập NexEdu**. Mình hỗ trợ bạn giải thích kiến thức công nghệ, tra cứu Skill/lộ trình trong Catalog và chuẩn bị đề xuất My Roadmap có xác nhận rõ ràng.',
    };
  }

  if (intent === 'CAPABILITIES') {
    if (isAgent2) {
      return {
        text:
          language === 'en'
            ? 'I support 3 research modes backed by official documentation (PostgreSQL, OWASP, W3C, Node.js, React, IETF RFC, and NexEdu Catalog): 1) App Blueprint with stack trade-offs and MVP scope; 2) Technology Comparison matrix marking unverified criteria as UNKNOWN; 3) Project-to-Skill mapping. Reports can be copied as Markdown or exported as PDF.'
            : 'Mình hỗ trợ **3 chế độ nghiên cứu** dựa trên tài liệu chính thức (PostgreSQL, OWASP, W3C, Node.js, React, IETF RFC và Catalog NexEdu):\n- **Tư vấn xây App:** Đề xuất kiến trúc, tech stack, chi phí có điều kiện và phạm vi MVP theo ràng buộc thực tế.\n- **So sánh công nghệ:** Lập ma trận ưu/nhược điểm có bằng chứng, không suy diễn khi thiếu dữ liệu.\n- **Kỹ năng dự án:** Xác định kỹ năng cốt lõi và liên kết với lộ trình trên NexEdu.\nSau khi hoàn tất, bạn có thể sao chép Markdown hoặc tải báo cáo PDF.',
        nextCheck:
          language === 'en'
            ? 'Try asking: "Compare PostgreSQL 16 and SQLite for a small free-tier web app."'
            : 'Ví dụ: “So sánh PostgreSQL 16 và SQLite cho hệ thống nhỏ ngân sách 0đ Free Tier.”',
      };
    }
    return {
      text:
        language === 'en'
          ? 'I can help you with:\n- **Tech & Concept Q&A:** Explain programming, SQL, backend/frontend concepts with annotated examples.\n- **Context-Aware Study Support:** Answer questions scoped to the Roadmap, Item, or Lesson you select.\n- **Catalog Discovery & My Roadmap:** Search public Skills or use `/create-roadmap` (or the Create Roadmap button) to preview and confirm changes to your My Roadmap.'
          : 'Mình có thể hỗ trợ bạn:\n- **Hỏi đáp kiến thức:** Giải thích khái niệm lập trình, SQL, kiến trúc và đoạn code kèm ví dụ dễ hiểu.\n- **Bám sát ngữ cảnh học tập:** Trả lời theo đúng Roadmap, môn học hoặc bài học bạn đang chọn.\n- **Lập & chỉnh sửa My Roadmap:** Tra cứu Skill công khai hoặc gõ `/create-roadmap <mục tiêu>` để xem trước cấu trúc lộ trình trước khi bạn xác nhận lưu.',
    };
  }

  if (intent === 'PLATFORM_INFO') {
    const text =
      language === 'en'
        ? 'NexEdu is a roadmap-centric technology learning platform. You can explore curated public Roadmaps and Skills, build personalized My Roadmaps from your CV/JD or learning goals, ask contextual study questions with the Learning Assistant, and run evidence-backed technical research in the Technology Research workspace.'
        : '**NexEdu** là nền tảng học công nghệ lấy **Roadmap (lộ trình học)** làm trung tâm. Trên NexEdu, bạn có thể:\n- Khám phá các Roadmap & Skill chuẩn trong Catalog công khai.\n- Tạo **My Roadmap** cá nhân từ CV/JD hoặc mục tiêu học tập.\n- Hỏi đáp và giải thích kiến thức theo ngữ cảnh với **Trợ lý học tập**.\n- Phân tích kiến trúc & so sánh công nghệ có trích dẫn tại **Nghiên cứu công nghệ**.';
    return isAgent2 ? { text, nextCheck: 'Nhập câu hỏi công nghệ bạn muốn nghiên cứu chuyên sâu.' } : { text };
  }

  // GRATITUDE
  const text =
    language === 'en'
      ? 'You are welcome! Let me know whenever you want to continue.'
      : isAgent2
        ? 'Không có chi! Bất cứ khi nào bạn cần phân tích kiến trúc hoặc so sánh công nghệ có bằng chứng, hãy đặt câu hỏi nhé.'
        : 'Không có chi! Cần giải thích thêm kiến thức hay lập My Roadmap, bạn cứ nhắn mình nhé.';
  return { text };
}

@Injectable()
export class AiRequestOptimizerService {
  private stats: OptimizerStats = {
    deterministicHits: 0,
    cacheHits: 0,
    cacheMisses: 0,
    cacheBypasses: 0,
    cacheErrors: 0,
    cacheWrites: 0,
  };

  constructor(private readonly cacheClientOverride?: CacheClientLike | null) {}

  getStats(): OptimizerStats {
    return { ...this.stats };
  }

  /**
   * Matches only clear, standalone greeting/identity/capability/FAQ utterances.
   * Any prompt with code, URLs, slash commands, long length, or technical/task terms
   * bypasses deterministic matching so the substantive request always reaches AI.
   */
  matchDeterministicIntent(params: {
    agent: OptimizerAgentKind;
    text: string;
    actorContext?: OptimizerActorContext;
  }): DeterministicIntentMatch | undefined {
    const trimmed = params.text.trim();
    if (!trimmed || trimmed.length > MAX_DETERMINISTIC_CHARS) return undefined;
    if (trimmed.startsWith('/') || /```|https?:\/\//iu.test(trimmed)) return undefined;

    const { folded } = normalizeIntentText(trimmed);
    if (!folded) return undefined;
    const words = folded.split(' ').filter(Boolean);
    if (words.length === 0 || words.length > MAX_DETERMINISTIC_WORDS) return undefined;

    let intent: DeterministicIntentKind | undefined;
    if (GREETING_PHRASES.has(folded)) intent = 'GREETING';
    else if (IDENTITY_PHRASES.has(folded)) intent = 'IDENTITY';
    else if (CAPABILITIES_PHRASES.has(folded)) intent = 'CAPABILITIES';
    else if (PLATFORM_INFO_PHRASES.has(folded)) intent = 'PLATFORM_INFO';
    else if (USER_IDENTITY_PHRASES.has(folded)) intent = 'USER_IDENTITY';
    else if (GRATITUDE_PHRASES.has(folded)) intent = 'GRATITUDE';

    if (!intent) {
      // Defensive guard: never match a greeting+question composite like "Xin chao, giai thich SQL JOIN"
      if (SUBSTANCE_OR_TECH_PATTERN.test(folded)) return undefined;
      return undefined;
    }

    const language = detectQueryLanguage(trimmed);
    const reply = formatDeterministicReply(params.agent, intent, language, params.actorContext);
    this.stats.deterministicHits += 1;
    console.info(
      JSON.stringify({
        event: 'ai.request_optimizer',
        outcome: 'DETERMINISTIC_HIT',
        agent: params.agent,
        intent,
        language,
        savedProviderCall: true,
      }),
    );
    return {
      intent,
      language,
      text: reply.text,
      ...(reply.nextCheck ? { nextCheck: reply.nextCheck } : {}),
      cacheable: false,
    };
  }

  /**
   * Strict eligibility predicate for shared response caching.
   * Excludes multi-turn follow-ups, grounded catalog/roadmap passages, personal/owner data,
   * images, practice mode, action candidates, and time-sensitive or personal queries.
   */
  isEligibleForSharedCache(input: CacheEligibilityInput): boolean {
    if (input.capability !== 'companion-text') return false;
    if (input.dataPolicy !== 'GENERAL') return false;
    if (input.historyLength > 0 || input.passagesCount > 0) return false;
    if (input.hasContextRefs || input.hasResearchContext || input.hasImages) return false;
    if (input.mode === 'PRACTICE' || input.isActionCandidate || input.isCatalogLookup) return false;
    const normalized = normalizeCacheQuery(input.query);
    if (normalized.length < 4 || normalized.length > 500) return false;
    const { folded } = normalizeIntentText(normalized);
    if (PERSONAL_OR_VOLATILE_QUERY_PATTERN.test(folded)) return false;
    return true;
  }

  buildCacheKey(input: CacheKeyInput): string {
    const language = input.language ?? detectQueryLanguage(input.query);
    const normalized = normalizeCacheQuery(input.query);
    const digest = createHash('sha256').update(normalized).digest('hex');
    const safeProfile = input.profileVersion.replace(/[^a-zA-Z0-9._@-]/gu, '_').slice(0, 80);
    const safeContent = input.contentVersion.replace(/[^a-zA-Z0-9._-]/gu, '_').slice(0, 64);
    return `cache:ai:resp:${AI_RESPONSE_CACHE_VERSION}:${input.capability}:${safeProfile}:${safeContent}:${language}:${digest}`;
  }

  private resolveCacheClient(): CacheClientLike | null {
    if (this.cacheClientOverride !== undefined) return this.cacheClientOverride;
    return getCacheClient();
  }

  async getCachedCompanionAnswer(input: CacheKeyInput): Promise<CompanionDraftAnswer | null> {
    const client = this.resolveCacheClient();
    if (!client) {
      this.stats.cacheMisses += 1;
      return null;
    }
    const language = input.language ?? detectQueryLanguage(input.query);
    const key = this.buildCacheKey({ ...input, language });
    try {
      const raw = await client.get(key);
      if (!raw) {
        this.stats.cacheMisses += 1;
        return null;
      }
      const parsedJson = JSON.parse(raw) as unknown;
      if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
        this.stats.cacheMisses += 1;
        return null;
      }
      const env = parsedJson as Partial<CachePayloadEnvelope>;
      if (
        env.version !== AI_RESPONSE_CACHE_VERSION ||
        env.capability !== input.capability ||
        env.profileVersion !== input.profileVersion ||
        env.contentVersion !== input.contentVersion ||
        env.language !== language
      ) {
        this.stats.cacheMisses += 1;
        return null;
      }
      const parsedAnswer = companionDraftAnswerSchema.safeParse(env.answer);
      if (
        !parsedAnswer.success ||
        parsedAnswer.data.groundingStatus !== 'GENERAL' ||
        parsedAnswer.data.actionDecision?.kind !== 'CHAT' ||
        parsedAnswer.data.blocks.length === 0 ||
        parsedAnswer.data.blocks.some((b) => b.evidence !== 'GENERAL' || b.citationRefs.length > 0)
      ) {
        this.stats.cacheMisses += 1;
        return null;
      }
      this.stats.cacheHits += 1;
      console.info(
        JSON.stringify({
          event: 'ai.request_optimizer',
          outcome: 'CACHE_HIT',
          capability: input.capability,
          language,
          savedProviderCall: true,
        }),
      );
      return parsedAnswer.data;
    } catch {
      this.stats.cacheErrors += 1;
      return null;
    }
  }

  async setCachedCompanionAnswer(
    input: CacheKeyInput & {
      answer: CompanionDraftAnswer;
      truncated?: boolean;
      ttlSeconds?: number;
    },
  ): Promise<boolean> {
    if (
      input.truncated ||
      input.answer.groundingStatus !== 'GENERAL' ||
      input.answer.actionDecision?.kind !== 'CHAT' ||
      input.answer.blocks.length === 0 ||
      input.answer.blocks.some((b) => b.evidence !== 'GENERAL' || b.citationRefs.length > 0)
    ) {
      this.stats.cacheBypasses += 1;
      return false;
    }
    const client = this.resolveCacheClient();
    if (!client) return false;
    const language = input.language ?? detectQueryLanguage(input.query);
    const key = this.buildCacheKey({ ...input, language });
    const payload: CachePayloadEnvelope = {
      version: AI_RESPONSE_CACHE_VERSION,
      capability: input.capability,
      profileVersion: input.profileVersion,
      contentVersion: input.contentVersion,
      language,
      answer: {
        groundingStatus: 'GENERAL',
        actionDecision: { kind: 'CHAT' },
        blocks: input.answer.blocks.map((b) => ({
          text: b.text,
          evidence: 'GENERAL',
          citationRefs: [],
        })),
      },
    };
    try {
      await client.setEx(key, input.ttlSeconds ?? AI_RESPONSE_CACHE_TTL_SECONDS, JSON.stringify(payload));
      this.stats.cacheWrites += 1;
      return true;
    } catch {
      this.stats.cacheErrors += 1;
      return false;
    }
  }

  recordCacheBypass(capability: 'companion-text'): void {
    this.stats.cacheBypasses += 1;
    console.info(
      JSON.stringify({
        event: 'ai.request_optimizer',
        outcome: 'CACHE_BYPASS',
        capability,
        savedProviderCall: false,
      }),
    );
  }
}
