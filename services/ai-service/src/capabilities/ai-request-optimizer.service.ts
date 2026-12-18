import { recordAiCacheEvent } from '../observability/ai-runtime-metrics.service.js';
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { getCacheClient } from '@lms/cache';
import { companionDraftAnswerSchema, companionKnowledgeBundleSchema, type CompanionDraftAnswer, type CompanionKnowledgeBundle } from '@lms/types';

export type OptimizerAgentKind = 'AGENT_1_COMPANION' | 'AGENT_2_RESEARCH';
export type DeterministicIntentKind =
  | 'GREETING'
  | 'IDENTITY'
  | 'CAPABILITIES'
  | 'PLATFORM_INFO'
  | 'USER_IDENTITY'
  | 'GRATITUDE';

export type UnifiedSystemIntentKind =
  | 'GREETING'
  | 'GRATITUDE'
  | 'FAREWELL'
  | 'ASSISTANT_INFO'
  | 'CAPABILITIES'
  | 'MODEL_INFO'
  | 'USER_IDENTITY'
  | 'PROFILE_READ'
  | 'LEARNING_DATA_READ';

export interface UnifiedSystemAuthorizedData {
  language?: 'vi' | 'en';
  query: string;
  actor: { authenticated: boolean; role?: string; displayName?: string };
  currentWorkflow?: { mode?: 'CHAT' | 'ROADMAP'; activeGoal?: string };
  capabilities?: { hasRoadmapWorkflow?: boolean; hasCoach?: boolean; hasAnalyst?: boolean };
  modelDisclosure?: {
    sections?: Array<{ slot: string; providerId: string; modelId: string; region: string; retention: string }>;
  };
  profile?: {
    available: boolean;
    setupComplete?: boolean;
    activeFields?: Array<{ label: string; valueSummary: string; expiresAt?: string }>;
  };
  memory?: string[];
  learning?: {
    available: boolean;
    roadmaps?: Array<{ title: string; progressSummary?: string }>;
  };
}

export const AI_RESPONSE_CACHE_VERSION = 'v2';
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

const FAREWELL_PHRASES = new Set([
  'tam biet',
  'chao tam biet',
  'hen gap lai',
  'bye',
  'bye bye',
  'goodbye',
  'see you',
  'see you later',
]);

const MODEL_INFO_PHRASES = new Set([
  'ban dung model gi',
  'ban dung model nao',
  'ban su dung model nao',
  'ban su dung model gi',
  'dung model nao',
  'dung model gi',
  'model nao',
  'model gi',
  'ban dung mo hinh nao',
  'ban dung mo hinh gi',
  'mo hinh ai nao',
  'dung ai nao',
  'ban la model gi',
  'what model are you',
  'what model do you use',
  'which model do you use',
  'which ai model',
  'what ai model',
]);

const PROFILE_READ_PHRASES = new Set([
  'ban nho gi ve toi',
  'ban biet gi ve toi',
  'ban luu gi ve toi',
  'ho so ai cua toi',
  'ai profile cua toi',
  'thong tin ho so ai',
  'nhung gi ban nho ve toi',
  'what do you remember about me',
  'what do you know about me',
  'my ai profile',
  'what have you saved about me',
]);

const LEARNING_DATA_READ_PHRASES = new Set([
  'toi dang hoc gi',
  'minh dang hoc gi',
  'lo trinh cua toi',
  'cac lo trinh cua toi',
  'tien do hoc cua toi',
  'tien do hoc tap cua toi',
  'my roadmaps',
  'my learning progress',
  'what am i learning',
]);

const UNIFIED_GREETING_EXTRA = new Set(['helllo', 'helo', 'hii', 'alo', 'chao nhe', 'chao ad nhe', 'xin chao ban', 'xin chao tro ly']);

const UNIFIED_WORKFLOW_OR_SUBSTANCE_PATTERN =
  /\b(?:tao lo trinh|lap lo trinh|xay dung lo trinh|sua lo trinh|chinh sua lo trinh|cap nhat lo trinh|them ky nang|them muc|xoa muc|on tap|kiem tra kien thuc|phan tich sau|phan tich nhieu nguon|so sanh|giai thich|chi tiet|huong dan lam|viet code|sua loi|debug|review)\b/u;

export function resolveUnifiedSystemIntent(
  text: string,
  _currentWorkflow?: { mode?: 'CHAT' | 'ROADMAP'; activeGoal?: string },
): UnifiedSystemIntentKind | undefined {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 110) return undefined;
  if (trimmed.startsWith('/') || /```|https?:\/\//iu.test(trimmed)) return undefined;

  const { folded } = normalizeIntentText(trimmed);
  if (!folded) return undefined;
  const words = folded.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 16) return undefined;

  if (LEARNING_DATA_READ_PHRASES.has(folded)) return 'LEARNING_DATA_READ';
  if (PROFILE_READ_PHRASES.has(folded)) return 'PROFILE_READ';
  if (MODEL_INFO_PHRASES.has(folded)) return 'MODEL_INFO';
  if (USER_IDENTITY_PHRASES.has(folded)) return 'USER_IDENTITY';

  if (SUBSTANCE_OR_TECH_PATTERN.test(folded) || UNIFIED_WORKFLOW_OR_SUBSTANCE_PATTERN.test(folded)) {
    return undefined;
  }

  if (GREETING_PHRASES.has(folded) || UNIFIED_GREETING_EXTRA.has(folded)) return 'GREETING';
  if (GRATITUDE_PHRASES.has(folded)) return 'GRATITUDE';
  if (FAREWELL_PHRASES.has(folded)) return 'FAREWELL';
  if (IDENTITY_PHRASES.has(folded) || PLATFORM_INFO_PHRASES.has(folded)) return 'ASSISTANT_INFO';
  if (CAPABILITIES_PHRASES.has(folded)) return 'CAPABILITIES';

  // Conservative single-clause paraphrase normalization for model / memory / greeting
  if (/^(?:xin )?chao(?: ban| tro ly| ai| minh)?(?: nhe| nha| a)?$/u.test(folded)) return 'GREETING';
  if (/^(?:cam on|thank(?:s| you))(?: ban| tro ly| nhieu| nhe| a)?$/u.test(folded)) return 'GRATITUDE';
  if (/^(?:tam biet|hen gap lai|bye)(?: ban| tro ly| nhe)?$/u.test(folded)) return 'FAREWELL';
  if (/^(?:ban )?(?:dang )?(?:dung|su dung) (?:model|mo hinh)(?: ai)? (?:gi|nao)(?: vay| the| a)?$/u.test(folded)) return 'MODEL_INFO';
  if (/^(?:ban )?(?:co )?nho (?:duoc )?(?:gi|thong tin gi) ve (?:toi|minh)(?: khong| ko)?$/u.test(folded)) return 'PROFILE_READ';

  return undefined;
}

export function buildUnifiedSystemAnswer(
  intent: UnifiedSystemIntentKind,
  data: UnifiedSystemAuthorizedData,
): { answer: CompanionDraftAnswer; bundle: CompanionKnowledgeBundle } {
  const language = data.language ?? detectQueryLanguage(data.query);
  let replyText = '';

  if (intent === 'GREETING') {
    const goalHint = data.currentWorkflow?.mode === 'ROADMAP' && data.currentWorkflow.activeGoal
      ? (language === 'en' ? ` Active roadmap goal: “${data.currentWorkflow.activeGoal}”.` : ` Mục tiêu lộ trình hiện tại: “${data.currentWorkflow.activeGoal}”.`)
      : '';
    replyText = language === 'en'
      ? `Hello! I am NexEdu AI.${goalHint} Would you like to explore a concept, practice with Study Coach, analyze sources, or build a personal Roadmap?`
      : `Xin chào! Mình là **NexEdu AI**.${goalHint} Bạn muốn hỏi đáp kiến thức, ôn tập, phân tích nguồn học hay xây dựng & chỉnh sửa lộ trình học hôm nay?`;
  } else if (intent === 'GRATITUDE') {
    replyText = language === 'en'
      ? 'You are welcome! Let me know whenever you want to continue learning or refining your roadmap.'
      : 'Không có chi! Bất cứ khi nào bạn cần giải thích kiến thức, ôn tập hoặc điều chỉnh lộ trình học, cứ nhắn mình nhé.';
  } else if (intent === 'FAREWELL') {
    replyText = language === 'en'
      ? 'Goodbye! Your saved conversations, AI Profile, and My Roadmaps will be here whenever you come back.'
      : 'Tạm biệt bạn! Hội thoại, Hồ sơ AI và My Roadmap đã lưu của bạn vẫn được giữ theo đúng quyền và thời hạn khi bạn quay lại.';
  } else if (intent === 'ASSISTANT_INFO') {
    replyText = language === 'en'
      ? 'I am **NexEdu AI**, the unified learning assistant on NexEdu. I help you understand tech concepts grounded in the NexEdu Catalog, practice with multi-question Study Coach sessions, analyze selected sources, and prepare/edit personal My Roadmaps with explicit confirmation.'
      : 'Mình là **NexEdu AI**, trợ lý học tập thống nhất trên nền tảng NexEdu. Mình hỗ trợ giải thích kiến thức công nghệ bám sát nguồn học NexEdu, ôn tập nhiều câu hỏi với Study Coach, phân tích nguồn học đã chọn và đề xuất Tạo & Sửa **My Roadmap** có bước xem trước và xác nhận rõ ràng.';
  } else if (intent === 'CAPABILITIES') {
    const itemsVi = [
      '- **Hỏi đáp kiến thức:** Giải thích khái niệm công nghệ, phân biệt nguồn hỗ trợ trực tiếp với kiến thức chung và tra cứu Roadmap/Skill/Item công khai.',
      ...(data.capabilities?.hasCoach !== false ? ['- **Ôn tập (Study Coach):** Luyện tập theo 3 mức độ (Đơn giản / Trung bình / Chi tiết) với gợi ý, phản hồi từng câu và tổng kết phiên.'] : []),
      ...(data.capabilities?.hasAnalyst !== false ? ['- **Phân tích chuyên sâu:** Tổng hợp nhiều nguồn học hoặc so sánh khái niệm thành kết quả có trích dẫn ngay trong workspace.'] : []),
      ...(data.capabilities?.hasRoadmapWorkflow !== false ? ['- **Tạo & Sửa Roadmap:** Chuyển sang chế độ Lộ trình để đề xuất cấu trúc nhiều giai đoạn, xem trước đồ thị và xác nhận lưu vào **My Roadmap**.'] : []),
      '- **Hồ sơ AI:** Quản lý mục tiêu, nền tảng và sở thích học tập; bạn có thể sửa hoặc quên từng trường bất kỳ lúc nào.',
    ];
    const itemsEn = [
      '- **Concept & Catalog Q&A:** Explain technical concepts, separate grounded Catalog evidence from general knowledge, and discover public Roadmaps/Skills/Items.',
      ...(data.capabilities?.hasCoach !== false ? ['- **Study Coach:** Multi-question practice at 3 depth levels (Simple / Standard / Detailed) with hints, feedback, and session summary.'] : []),
      ...(data.capabilities?.hasAnalyst !== false ? ['- **Deep Analysis:** Synthesize or compare selected sources into a cited workspace artifact.'] : []),
      ...(data.capabilities?.hasRoadmapWorkflow !== false ? ['- **Create & Edit Roadmap:** Switch to Roadmap mode to curate multi-stage proposals, preview the graph, and confirm saving to **My Roadmap**.'] : []),
      '- **AI Profile:** Manage learning goals, background, and study preferences with per-field forget.',
    ];
    replyText = language === 'en'
      ? `Here is what NexEdu AI can help you with:\n${itemsEn.join('\n')}`
      : `Mình có thể hỗ trợ bạn các tác vụ sau ngay trong workspace này:\n${itemsVi.join('\n')}`;
  } else if (intent === 'MODEL_INFO') {
    const sections = data.modelDisclosure?.sections ?? [];
    if (sections.length > 0) {
      const uniqueModels = [...new Map(sections.map(s => [`${s.providerId}:${s.modelId}`, s])).values()];
      const list = uniqueModels.map(s => `- ${s.providerId} (\`${s.modelId}\`) — khu vực xử lý: ${s.region}`).join('\n');
      replyText = language === 'en'
        ? `NexEdu AI routes requests dynamically through the currently approved processing routes:\n${list}\nThe exact route for an individual reply depends on the task type and live availability.`
        : `NexEdu AI điều phối yêu cầu qua các tuyến mô hình đã được phê duyệt trong cấu hình hiện tại:\n${list}\nTuyến cụ thể cho từng câu trả lời phụ thuộc loại tác vụ và khả năng đáp ứng tại thời điểm gửi; câu trả lời hệ thống cục bộ hiện tại không gọi mô hình ngoài.`;
    } else {
      replyText = language === 'en'
        ? 'NexEdu AI uses the currently approved provider routes configured for this workspace. Detailed route disclosures are available in the consent details.'
        : 'NexEdu AI sử dụng các tuyến mô hình đã được phê duyệt theo cấu hình hiện hành của hệ thống. Bạn có thể xem chi tiết nhà cung cấp, khu vực xử lý và chính sách lưu giữ trong mục xác nhận sử dụng AI.';
    }
  } else if (intent === 'USER_IDENTITY') {
    if (!data.actor.authenticated) {
      replyText = language === 'en'
        ? 'You are browsing as a guest. Please sign in to use your AI Profile and save My Roadmaps.'
        : 'Bạn hiện chưa đăng nhập. Hãy đăng nhập để dùng Hồ sơ AI và lưu My Roadmap cá nhân.';
    } else {
      const roleLabel = language === 'en' ? roleLabelEn(data.actor.role) : roleLabelVi(data.actor.role);
      const namePart = data.actor.displayName ? ` (${data.actor.displayName})` : '';
      replyText = language === 'en'
        ? `You are signed in as **${roleLabel}**${namePart}. You can review or edit your learning preferences in **AI Profile** (/ai?view=preferences).`
        : `Bạn đang đăng nhập với vai trò **${roleLabel}**${namePart}. Bạn có thể xem hoặc cập nhật thông tin học tập tại **Hồ sơ AI**.`;
    }
  } else if (intent === 'PROFILE_READ') {
    if (!data.profile?.available) {
      replyText = language === 'en'
        ? 'I could not read your AI Profile right now. Please open AI Profile to view or manage your saved fields.'
        : 'Hiện chưa thể đọc Hồ sơ AI từ máy chủ. Bạn hãy mở mục **Hồ sơ AI** hoặc thử lại sau nhé.';
    } else if (!data.profile.activeFields?.length) {
      replyText = language === 'en'
        ? 'I currently have no confirmed AI Profile fields saved for your account (retained up to 90 days unless forgotten earlier).'
        : 'Hiện chưa có trường nào được xác nhận trong **Hồ sơ AI** của bạn (lưu tối đa 90 ngày và có thể xóa từng trường bất cứ lúc nào).';
    } else {
      const lines = data.profile.activeFields.map(f => `- **${f.label}:** ${f.valueSummary}`);
      replyText = language === 'en'
        ? `Here are the confirmed facts currently active in your **AI Profile** (retained up to 90 days, editable or forgettable per field):\n${lines.join('\n')}`
        : `Dưới đây là các thông tin bạn đã xác nhận và đang còn hiệu lực trong **Hồ sơ AI** (hiệu lực 90 ngày, có thể sửa hoặc quên từng mục):\n${lines.join('\n')}`;
    }
    if (data.memory?.length) replyText += language === 'en'
      ? `\n\nSelected educational notes from earlier conversations and reviews (AI-derived, not confirmed mastery; retained with their source, up to 365 days; delete the source conversation to forget):\n${data.memory.slice(0, 5).join('\n')}`
      : `\n\nGhi nhận học tập chọn lọc từ hội thoại và ôn tập trước đây (do AI tổng hợp, chưa xác minh năng lực; lưu theo nguồn tối đa 365 ngày, xóa hội thoại nguồn để quên):\n${data.memory.slice(0, 5).join('\n')}`;
  } else if (intent === 'LEARNING_DATA_READ') {
    if (!data.learning?.available) {
      replyText = language === 'en'
        ? 'I could not read your My Roadmaps right now. Please open My Roadmaps directly to view your saved roadmaps.'
        : 'Hiện chưa thể đọc dữ liệu **My Roadmap** từ máy chủ lúc này. Bạn có thể mở trực tiếp trang My Roadmap hoặc thử lại sau.';
    } else if (!data.learning.roadmaps?.length) {
      replyText = language === 'en'
        ? 'You do not have any saved My Roadmaps yet. Switch to **Create & Edit Roadmap** mode whenever you want to build one.'
        : 'Bạn chưa có **My Roadmap** nào được lưu. Bạn có thể chuyển sang chế độ **Tạo & Sửa Roadmap** để bắt đầu xây dựng lộ trình cá nhân.';
    } else {
      const lines = data.learning.roadmaps.map(r => r.progressSummary ? `- **${r.title}** (${r.progressSummary})` : `- **${r.title}**`);
      replyText = language === 'en'
        ? `Your current **My Roadmaps** from NexEdu:\n${lines.join('\n')}`
        : `Các **My Roadmap** hiện có của bạn trên NexEdu:\n${lines.join('\n')}`;
    }
  }

  const answer = companionDraftAnswerSchema.parse({
    groundingStatus: 'GENERAL',
    blocks: [{ text: replyText, evidence: 'GENERAL', citationRefs: [] }],
  });
  const bundle = companionKnowledgeBundleSchema.parse({
    query: data.query,
    passages: [],
    relatedResources: [],
    retrievalReason: 'NO_MATCH',
  });
  return { answer, bundle };
}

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
            : 'Xin chào! Mình là Trợ lý Nghiên cứu Công nghệ của NexEdu. Bạn hãy mô tả yêu cầu nghiên cứu. Mình tự xác định cách phân tích, tìm tài liệu phù hợp và lập báo cáo có trích dẫn.',
        nextCheck:
          language === 'en'
            ? 'Describe your research goal naturally, including any combined comparison, architecture and learning objectives.'
            : 'Nhập mục tiêu cụ thể; có thể kết hợp so sánh công nghệ, kiến trúc ứng dụng và kỹ năng cần học.',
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
            ? 'Describe one or several research objectives naturally: App Blueprint, technology comparisons and project-to-skill mapping can be combined. I find approved official documentation, scoped open-source references and NexEdu Catalog links, distinguish verified findings from model advice, and provide an on-screen report with PDF and Markdown downloads.'
            : 'Mình hỗ trợ yêu cầu nghiên cứu tự nhiên, kết hợp phân tích kiến trúc, so sánh công nghệ và kỹ năng cần học. Mình tìm tài liệu chính thức được phép, nguồn mã nguồn mở phù hợp và Catalog NexEdu; phân biệt bằng chứng đã kiểm chứng với tư vấn mô hình. Bạn có thể xem báo cáo trực tiếp và tải PDF hoặc Markdown.',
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
    if (/[`@_{}=<>\\]|\b[a-z]+[A-Z]\w*|\b[A-Z][a-z]+[A-Z]\w*/u.test(input.query)) return false;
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
    const digest = createHash('sha256').update(JSON.stringify([normalized, input.profileVersion, input.contentVersion])).digest('hex');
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
      recordAiCacheEvent('response', 'miss');
      return null;
    }
    const language = input.language ?? detectQueryLanguage(input.query);
    const key = this.buildCacheKey({ ...input, language });
    try {
      const raw = await client.get(key);
      if (!raw) {
        this.stats.cacheMisses += 1;
        recordAiCacheEvent('response', 'miss');
        return null;
      }
      const parsedJson = JSON.parse(raw) as unknown;
      if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
        this.stats.cacheMisses += 1;
        recordAiCacheEvent('response', 'miss');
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
        recordAiCacheEvent('response', 'miss');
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
        recordAiCacheEvent('response', 'miss');
        return null;
      }
      this.stats.cacheHits += 1;
      recordAiCacheEvent('response', 'hit');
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
      recordAiCacheEvent('response', 'error');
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
      recordAiCacheEvent('response', 'bypass');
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
      recordAiCacheEvent('response', 'error');
      return false;
    }
  }

  recordCacheBypass(capability: 'companion-text'): void {
    this.stats.cacheBypasses += 1;
    recordAiCacheEvent('response', 'bypass');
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
