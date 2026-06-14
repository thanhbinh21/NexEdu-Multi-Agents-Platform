import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { randomUUID, createHash } from 'crypto';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma';
import { createSuccessResponse, createErrorResponse } from '@lms/types';
import { logger } from '../lib/logger';
import { PrismaService } from '../prisma/prisma.service';
import { checkRateLimit, generateText, isGeminiRateLimitError } from '../lib/gemini';
import { verifyEnrollment } from '../lib/access-control';
import { fetchCourseContext, fetchLessonAiContext, fetchCompletionStatus, fetchLessonCompletionStatus } from '../lib/course-client';
import { AI_SERVICE_ENV } from '../lib/env';
import {
  buildContextPack,
  buildQuizBlueprint,
  evaluateAndSelectQuizQuestions,
  formatBlueprintForPrompt,
  formatContextQualityForPrompt,
  hasMinimumFinalQuizContext,
  hasMinimumLessonQuizContext,
  type ContextPack,
  type QuizBlueprint,
  type QuizQualityReport,
} from '../lib/ai-quality';

// ─── Constants ──────────────────────────────────────────────────────────────────

const MAX_QUIZ_PER_DAY = 20;
const QUIZ_RATE_LIMIT_WINDOW = 86400;
const QUIZ_PASS_SCORE = 70;
const QUIZ_SESSION_EXPIRY_MINUTES = 30;
const LESSON_QUIZ_MAX_QUESTIONS = 10;
const FINAL_QUIZ_MAX_QUESTIONS = 20;
const MAX_LESSON_QUIZ_CONTEXT_CHARS = 3500;
const MAX_COURSE_QUIZ_CONTEXT_CHARS = 3800;
const MAX_DESCRIPTION_CHARS = 500;
const MAX_LESSON_SUMMARY_CHARS = 180;

// ─── Types ─────────────────────────────────────────────────────────────────────

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizQuestionClient {
  question: string;
  options: string[];
}

interface QuizCorrectData {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

type CourseContext = NonNullable<Awaited<ReturnType<typeof fetchCourseContext>>>;
type LessonContext = CourseContext['curriculum'][number]['lessons'][number];

const quizQuestionSchema = z.object({
  question: z.string().trim().min(8),
  options: z.array(z.string().trim().min(1)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(3),
}).transform((item) => ({
  question: sanitizeText(item.question),
  options: item.options.map((option) => sanitizeText(option)).slice(0, 4),
  correctIndex: item.correctIndex,
  explanation: sanitizeText(item.explanation),
}));

const quizQuestionArraySchema = z.array(quizQuestionSchema).min(1).max(FINAL_QUIZ_MAX_QUESTIONS);

function sanitizeText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFC')
    .replace(/^\uFEFF/, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[┌┐└┘├┤┬┴┼═║╔╗╚╝]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeMultilineText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFC')
    .replace(/^\uFEFF/, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[┌┐└┘├┤┬┴┼═║╔╗╚╝]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncateText(value: string | null | undefined, maxChars: number): string {
  const clean = sanitizeText(value);
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(0, maxChars - 3)).trim()}...`;
}

function splitSentences(value: string | null | undefined, maxSentences = 2): string {
  const clean = sanitizeText(value);
  if (!clean) return '';
  const sentences = clean.match(/[^.!?。！？]+[.!?。！？]?/g) || [clean];
  return truncateText(sentences.slice(0, maxSentences).join(' '), MAX_LESSON_SUMMARY_CHARS);
}

function extractKeywordsFromText(value: string, maxKeywords = 8): string[] {
  const ignored = new Set([
    'khoa', 'hoc', 'bai', 'chuong', 'noi', 'dung', 'giang', 'vien', 'thuc', 'hanh',
    'course', 'lesson', 'chapter', 'the', 'and', 'with', 'for', 'can', 'ban', 'mot',
  ]);
  const matches = sanitizeText(value)
    .toLowerCase()
    .match(/[a-z0-9.+#-]{3,}|[a-z]+\.js|next\.js/gi) || [];
  const keywords: string[] = [];
  for (const item of matches) {
    const keyword = item.trim().toLowerCase();
    if (ignored.has(keyword) || keywords.includes(keyword)) continue;
    keywords.push(keyword);
    if (keywords.length >= maxKeywords) break;
  }
  return keywords;
}

function compactContext(value: string, maxChars: number): string {
  const clean = sanitizeMultilineText(value);
  if (clean.length <= maxChars) return clean;
  const lines = clean.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const selected: string[] = [];
  let total = 0;
  for (const line of lines) {
    const next = truncateText(line, 240);
    if (total + next.length + 1 > maxChars) break;
    selected.push(next);
    total += next.length + 1;
  }
  const result = selected.join('\n').trim();
  return result || truncateText(clean, maxChars);
}

function buildCompactQuizContext(course: CourseContext): string {
  const contextParts: string[] = [
    `Course: ${sanitizeText(course.title)}`,
    course.description ? `Description: ${truncateText(course.description, MAX_DESCRIPTION_CHARS)}` : '',
    course.category ? `Category: ${sanitizeText(course.category)}` : '',
    course.level ? `Level: ${sanitizeText(course.level)}` : '',
  ].filter(Boolean);

  const courseKeywords = extractKeywordsFromText([
    course.title,
    course.description || '',
    ...course.curriculum.flatMap((chapter) => [
      chapter.title,
      ...chapter.lessons.flatMap((lesson) => [lesson.title, lesson.content || '']),
    ]),
  ].join(' '), 16);
  if (courseKeywords.length > 0) {
    contextParts.push(`Keywords: ${courseKeywords.join(', ')}`);
  }

  contextParts.push('Curriculum:');
  for (const chapter of course.curriculum) {
    contextParts.push(`- Chapter: ${sanitizeText(chapter.title)}`);
    for (const lesson of chapter.lessons) {
      const summary = splitSentences(lesson.content, 2);
      const lessonKeywords = extractKeywordsFromText(`${lesson.title} ${lesson.content || ''}`, 5);
      contextParts.push([
        `  - Lesson: ${sanitizeText(lesson.title)}`,
        summary ? `summary: ${summary}` : '',
        lessonKeywords.length > 0 ? `keywords: ${lessonKeywords.join(', ')}` : '',
      ].filter(Boolean).join(' | '));
    }
  }

  contextParts.push('Instruction: Generate a final course quiz from this compact metadata only. Do not require full transcripts.');
  return compactContext(contextParts.join('\n'), MAX_COURSE_QUIZ_CONTEXT_CHARS);
}

function buildLessonKeywordContext(course: CourseContext, lesson: LessonContext | undefined): string {
  const lessonChapter = lesson
    ? course.curriculum.find((chapter) => chapter.lessons.some((item) => item.id === lesson.id))
    : undefined;

  return [
    `Khoa hoc: ${course.title}`,
    course.description?.trim() ? `Mo ta khoa hoc: ${course.description.trim()}` : '',
    course.category ? `Danh muc: ${course.category}` : '',
    course.level ? `Trinh do: ${course.level}` : '',
    lessonChapter ? `Chuong: ${lessonChapter.title}` : '',
    lesson ? `Bai hoc: ${lesson.title}` : '',
    lesson?.content?.trim() ? `Noi dung giang vien: ${lesson.content.trim()}` : '',
    lesson?.videoUrl ? `Nguon video: ${lesson.sourceType} - ${lesson.videoUrl}` : '',
    lesson?.duration ? `Thoi luong: ${lesson.duration} giay` : '',
    'Che do AI: Tao cau hoi best-effort tu title, mo ta, noi dung giang vien va tu khoa lien quan truc tiep.',
  ].filter(Boolean).join('\n');
}

const QUIZ_SYSTEM_INSTRUCTION = `You generate LMS multiple-choice quizzes.
Return raw JSON only. No markdown fences. No prose. No explanation outside JSON.
The response must be a valid JSON array starting with [ and ending with ].
Each item must be: {"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"..."}.
Use Vietnamese text inside JSON string values. Escape quotes and newlines correctly.`;

function buildLessonQuizPrompt(
  lessonTitle: string, textContent: string, courseTitle: string, level: string,
  count: number, blueprint: QuizBlueprint, contextPack: ContextPack,
): string {
  return `Return exactly ${count} MCQ questions as raw JSON array only.
Topic: lesson "${sanitizeText(lessonTitle)}" in course "${sanitizeText(courseTitle)}". Level: ${sanitizeText(level)}.

CONTEXT_QUALITY:
${formatContextQualityForPrompt(contextPack)}

ASSESSMENT_BLUEPRINT:
${formatBlueprintForPrompt(blueprint)}

COMPACT_LESSON_CONTEXT:
${compactContext(textContent, MAX_LESSON_QUIZ_CONTEXT_CHARS)}

Rules:
- 4 options per question.
- correctIndex must be 0, 1, 2, or 3.
- Explanation is one short Vietnamese sentence.
- Avoid duplicate questions, duplicate option sets, and vague metadata-only wording.
- Match each question to a blueprint row and mix recall, understanding, and application.
- Output raw JSON only. No markdown. No text before or after JSON.`;
}

function buildFinalQuizPrompt(
  courseTitle: string, level: string, combinedContent: string,
  count: number, blueprint: QuizBlueprint, contextPack: ContextPack,
): string {
  return `Return exactly ${count} final-course MCQ questions as raw JSON array only.
Course: "${sanitizeText(courseTitle)}". Level: ${sanitizeText(level)}.

CONTEXT_QUALITY:
${formatContextQualityForPrompt(contextPack)}

ASSESSMENT_BLUEPRINT:
${formatBlueprintForPrompt(blueprint)}

COMPACT_COURSE_CONTEXT:
${compactContext(combinedContent, MAX_COURSE_QUIZ_CONTEXT_CHARS)}

Rules:
- Cover multiple chapters/lessons.
- Mix recall, understanding, and practical application.
- 4 options per question.
- correctIndex must be 0, 1, 2, or 3.
- Explanation is one short Vietnamese sentence.
- Avoid duplicate questions, duplicate option sets, and overusing one correct answer index.
- Do not ask questions that could fit any course without course-specific context.
- Output raw JSON only. No markdown. No text before or after JSON.`;
}

function rotateOptions(options: string[], correctIndex: number): string[] {
  const [correct, ...wrong] = options;
  const result = [...wrong];
  result.splice(correctIndex, 0, correct);
  return result;
}

function buildStaticFallbackQuiz(
  courseTitle: string, lessonTitle: string | undefined, count: number, keywords: string[] = [],
): QuizQuestion[] {
  const subject = lessonTitle ? `bài "${lessonTitle}"` : `khóa học "${courseTitle}"`;
  const cleanKeywords = Array.from(new Set(
    (keywords.length > 0 ? keywords : extractKeywordsFromText(`${courseTitle} ${lessonTitle || ''}`, count + 6))
      .map((item) => sanitizeText(item))
      .filter(Boolean),
  ));
  const topicPool = cleanKeywords.length > 0
    ? cleanKeywords
    : ['kiến thức cốt lõi', 'ứng dụng thực tế', 'quy trình học tập', 'lỗi thường gặp', 'cách ôn tập'];
  const templates = [
    (topic: string) => ({
      question: `Trong ${subject}, mục tiêu học tập gắn với "${topic}" là gì?`,
      options: [
        `Nắm được ý nghĩa của "${topic}" và biết áp dụng vào đúng ngữ cảnh.`,
        `Ghi nhớ tên "${topic}" nhưng không cần hiểu cách dùng.`,
        `Bỏ qua "${topic}" vì nội dung này không ảnh hưởng đến bài học.`,
        `Xem "${topic}" là lỗi hệ thống thay vì một nội dung cần học.`,
      ],
      correctIndex: 0,
      explanation: `Cần hiểu "${topic}" theo ngữ cảnh của ${subject} để vận dụng đúng.`,
    }),
    (topic: string) => ({
      question: `Khi ôn lại ${subject}, cách học hiệu quả nhất với chủ đề "${topic}" là gì?`,
      options: [
        `Tìm ví dụ hoặc bài tập nhỏ để kiểm tra hiểu biết về "${topic}".`,
        `Chỉ đọc lướt tiêu đề rồi chuyển sang phần khác.`,
        `Chọn ngẫu nhiên đáp án vì "${topic}" không cần luyện tập.`,
        `Học thuộc từng chữ mà không liên hệ với bài học.`,
      ],
      correctIndex: 0,
      explanation: `Ví dụ và bài tập giúp biến "${topic}" thành kiến thức có thể dùng được.`,
    }),
    (topic: string) => ({
      question: `Dấu hiệu nào cho thấy bạn đã hiểu chủ đề "${topic}" trong ${subject}?`,
      options: [
        `Bạn có thể giải thích lại bằng lời của mình và nêu ví dụ phù hợp.`,
        `Bạn chỉ nhớ vị trí xuất hiện của chủ đề trong video.`,
        `Bạn tránh mọi câu hỏi liên quan đến "${topic}".`,
        `Bạn chỉ học đáp án mẫu mà không hiểu lý do.`,
      ],
      correctIndex: 0,
      explanation: `Tự giải thích và nêu ví dụ là dấu hiệu hiểu thật, không chỉ ghi nhớ.`,
    }),
  ];

  return Array.from({ length: count }, (_, index) => {
    const topic = topicPool[index % topicPool.length];
    const question = templates[index % templates.length](topic);
    return {
      ...question,
      correctIndex: index % 4,
      options: rotateOptions(question.options, index % 4),
    };
  });
}

function getQuizMaxTokens(expectedCount: number): number {
  return Math.min(4096, Math.max(1800, expectedCount * 260));
}

function stripMarkdownFences(raw: string): string {
  return raw.trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
}

function extractJsonCandidate(raw: string): string {
  const clean = stripMarkdownFences(raw).replace(/^\uFEFF/, '');
  const arrayStart = clean.indexOf('[');
  const arrayEnd = clean.lastIndexOf(']');
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    return clean.slice(arrayStart, arrayEnd + 1);
  }
  const objectStart = clean.indexOf('{');
  const objectEnd = clean.lastIndexOf('}');
  if (objectStart >= 0 && objectEnd > objectStart) {
    return clean.slice(objectStart, objectEnd + 1);
  }
  throw new Error('LLM response khong chua JSON array/object');
}

function hashQuestions(questions: QuizQuestion[]): string {
  return createHash('sha256').update(JSON.stringify(questions)).digest('hex');
}

async function generateQuizWithLLM(
  prompt: string, expectedCount: number, retryPrompt?: string,
): Promise<{ questions: QuizQuestion[]; raw: string }> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const activePrompt = attempt === 1 ? prompt : (retryPrompt || compactContext(prompt, 2200));
    const raw = await generateText(activePrompt, QUIZ_SYSTEM_INSTRUCTION, {
      temperature: attempt === 1 ? 0.3 : 0.1,
      maxTokens: getQuizMaxTokens(expectedCount),
    });
    try {
      const jsonCandidate = extractJsonCandidate(raw);
      const parsed = JSON.parse(jsonCandidate);
      const maybeQuestions = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { questions?: unknown }).questions)
          ? (parsed as { questions: unknown[] }).questions
          : parsed;
      const validation = quizQuestionArraySchema.safeParse(maybeQuestions);
      if (!validation.success) {
        throw new Error(validation.error.issues.map((issue) => issue.message).join('; '));
      }
      return { questions: validation.data.slice(0, expectedCount), raw };
    } catch (parseErr) {
      logger.warn({ attempt, err: parseErr, rawPreview: sanitizeText(raw).slice(0, 300) }, 'Quiz LLM: parse/validate that bai');
      if (attempt >= maxAttempts) throw parseErr;
    }
  }
  throw new Error('generateQuizWithLLM: het so lan thu');
}

// ─── Validation Schemas ─────────────────────────────────────────────────────────

const generateQuizSchema = z.object({
  courseId: z.string().uuid(),
  lessonId: z.string().uuid().optional(),
  quizType: z.enum(['LESSON', 'FINAL_COURSE']).default('LESSON'),
  questionCount: z.number().int().min(3).max(20).default(5),
});

const submitQuizSchema = z.object({
  sessionId: z.string().uuid(),
  answers: z.array(z.number().int().min(0).max(3)).min(3).max(20),
});

@Injectable()
export class QuizService {
  constructor(private readonly prisma: PrismaService) {}

  async generateQuiz(body: any, userId: string, traceId: string) {
    const parsed = generateQuizSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0].message, 400, traceId), HttpStatus.BAD_REQUEST);
    }

    const { courseId, lessonId, quizType, questionCount } = parsed.data;
    if (quizType === 'LESSON' && !lessonId) {
      throw new HttpException(createErrorResponse('lessonId is required for lesson quiz', 400, traceId), HttpStatus.BAD_REQUEST);
    }

    const enrolled = await verifyEnrollment(userId, courseId, traceId);
    if (!enrolled) {
      throw new HttpException(createErrorResponse('Bạn chưa ghi danh khóa học này', 403, traceId), HttpStatus.FORBIDDEN);
    }

    const rateKey = `ratelimit:ai:quiz:${userId}`;
    const rate = await checkRateLimit(rateKey, MAX_QUIZ_PER_DAY, QUIZ_RATE_LIMIT_WINDOW);
    if (!rate.allowed) {
      throw new HttpException(createErrorResponse('Đã đạt giới hạn 20 quiz mỗi ngày. Vui lòng thử lại sau.', 429, traceId), HttpStatus.TOO_MANY_REQUESTS);
    }

    const effectiveLessonId = quizType === 'LESSON' ? lessonId : undefined;

    if (quizType === 'LESSON' && effectiveLessonId) {
      const lessonDone = await fetchLessonCompletionStatus(userId, effectiveLessonId, traceId);
      if (lessonDone === false) {
        throw new HttpException(createErrorResponse('Bạn cần hoàn thành bài học trước khi làm quiz.', 403, traceId), HttpStatus.FORBIDDEN);
      }
    }

    const effectiveCount = Math.min(
      questionCount,
      quizType === 'FINAL_COURSE' ? FINAL_QUIZ_MAX_QUESTIONS : LESSON_QUIZ_MAX_QUESTIONS,
    );
    const course = await fetchCourseContext(courseId, traceId);
    if (!course) {
      throw new HttpException(createErrorResponse('Không thể lấy thông tin khóa học', 500, traceId), HttpStatus.INTERNAL_SERVER_ERROR);
    }

    if (quizType === 'LESSON' && effectiveLessonId) {
      const lessonInCourse = course.curriculum.flatMap((ch) => ch.lessons).some((l) => l.id === effectiveLessonId);
      if (!lessonInCourse) {
        throw new HttpException(createErrorResponse('Lesson does not belong to this course', 403, traceId), HttpStatus.FORBIDDEN);
      }
    }

    // Check for existing PENDING session
    const existingSession = await this.prisma.aiQuizSession.findFirst({
      where: {
        userId, courseId, quizType, status: 'PENDING',
        expiresAt: { gt: new Date() },
        ...(effectiveLessonId ? { lessonId: effectiveLessonId } : { lessonId: null }),
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existingSession) {
      const questions = existingSession.questions as unknown as QuizQuestionClient[];
      const contextSnapshot = existingSession.contextSnapshot as {
        coverage?: ContextPack['coverage'];
        contextQuality?: ContextPack['coverage']['quality'];
      } | null;
      const qualityReport = existingSession.qualityReport as QuizQualityReport | null;
      const shouldDiscardFinalFallback = quizType === 'FINAL_COURSE'
        && (
          existingSession.totalQ < effectiveCount
          || Boolean(qualityReport?.warnings?.includes('DEMO_FALLBACK_QUIZ'))
        );

      if (shouldDiscardFinalFallback) {
        await this.prisma.aiQuizSession.update({
          where: { id: existingSession.id },
          data: { status: 'EXPIRED' },
        });
      } else {
        return createSuccessResponse({
          sessionId: existingSession.id,
          questions,
          totalQuestions: existingSession.totalQ,
          expiresAt: existingSession.expiresAt.toISOString(),
          reused: true,
          contextQuality: contextSnapshot?.contextQuality ?? contextSnapshot?.coverage?.quality,
          coverage: contextSnapshot?.coverage,
          qualityReport,
          warnings: qualityReport?.warnings ?? [],
        }, 'Quiz session returned', traceId);
      }
    }

    // Context check
    let textContent: string = '';
    let contextErrorCode: string | undefined;
    const lessonContextMap: Record<string, Awaited<ReturnType<typeof fetchLessonAiContext>> | null | undefined> = {};

    if (quizType === 'LESSON' && effectiveLessonId) {
      const ctx = await this.hasValidLessonQuizContext(effectiveLessonId, traceId);
      if (ctx.lessonContext) lessonContextMap[effectiveLessonId] = ctx.lessonContext;
      if (!ctx.available) {
        const lesson = course.curriculum.flatMap((ch) => ch.lessons).find((l) => l.id === effectiveLessonId);
        const fallback = buildLessonKeywordContext(course, lesson);
        if (fallback.trim()) {
          textContent = `[AUTO_CONTEXT]\n${compactContext(fallback, MAX_LESSON_QUIZ_CONTEXT_CHARS)}`;
        } else {
          contextErrorCode = ctx.reason;
        }
      } else {
        textContent = compactContext(ctx.textContent!, MAX_LESSON_QUIZ_CONTEXT_CHARS);
      }
    } else {
      textContent = buildCompactQuizContext(course);
      if (!textContent.trim()) {
        contextErrorCode = course.curriculum.length === 0 ? 'EMPTY_COURSE' : 'INSUFFICIENT_CONTENT';
      }
    }

    const contextPack = buildContextPack(course, lessonContextMap, effectiveLessonId);
    if (quizType === 'LESSON' && effectiveLessonId && !hasMinimumLessonQuizContext(contextPack, effectiveLessonId)) {
      contextErrorCode = contextErrorCode || 'INSUFFICIENT_CONTENT';
    }
    if (quizType === 'FINAL_COURSE' && !hasMinimumFinalQuizContext(contextPack)) {
      contextErrorCode = contextErrorCode || 'INSUFFICIENT_COURSE_COVERAGE';
    }

    if (contextErrorCode) {
      const errorMessages: Record<string, string> = {
        TRANSCRIPT_NOT_READY: 'AI đang chuẩn bị ngữ cảnh bài học. Vui lòng quay lại sau.',
        VIDEO_TOO_LARGE: 'Video vượt giới hạn xử lý. Vui lòng chia nhỏ video.',
        INSUFFICIENT_CONTENT: 'Bài học chưa có thông tin tối thiểu để tạo quiz.',
        COURSE_SERVICE_UNAVAILABLE: 'Không thể lấy ngữ cảnh khóa học lúc này. Vui lòng thử lại sau.',
        EMPTY_COURSE: 'Khóa học chưa có bài học để tạo quiz.',
        COURSE_NOT_FOUND: 'Không tìm thấy khóa học.',
        INSUFFICIENT_COURSE_COVERAGE: 'Ngữ cảnh khóa học chưa đủ rộng để tạo bài kiểm tra cuối khóa đạt chuẩn chứng chỉ.',
      };
      throw new HttpException(
        createErrorResponse(errorMessages[contextErrorCode] || 'Quiz không khả dụng cho bài học này.', 422, traceId),
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Check 100% completion for FINAL_COURSE quiz
    if (quizType === 'FINAL_COURSE') {
      const completion = await fetchCompletionStatus(userId, courseId, traceId);
      if (!completion || !completion.isCompleted) {
        throw new HttpException(createErrorResponse('Bạn cần hoàn thành 100% bài học trước khi làm bài kiểm tra cuối khóa.', 403, traceId), HttpStatus.FORBIDDEN);
      }
    }

    const maxContextChars = quizType === 'FINAL_COURSE' ? MAX_COURSE_QUIZ_CONTEXT_CHARS : MAX_LESSON_QUIZ_CONTEXT_CHARS;
    textContent = compactContext(`${textContent}

YEU CAU KEYWORD_EXPANSION:
- Tao quiz dua tren chu de, tu khoa, tieu de, mo ta va text giang vien cung cap.
- Duoc mo rong sang kien thuc nen tang lien quan truc tiep den khoa hoc/bai hoc.
- Khong can transcript am thanh day du.
- Tranh hoi vao chi tiet qua cu the neu ngu canh khong neu ro.`, maxContextChars);

    const blueprint = buildQuizBlueprint(course, quizType, effectiveCount, effectiveLessonId);
    const candidateCount = Math.min(
      quizType === 'FINAL_COURSE' ? FINAL_QUIZ_MAX_QUESTIONS : LESSON_QUIZ_MAX_QUESTIONS,
      effectiveCount + (quizType === 'FINAL_COURSE' ? 2 : 3),
    );

    let prompt: string;
    let retryPrompt: string;
    let lessonTitle: string | undefined;
    if (quizType === 'LESSON' && effectiveLessonId) {
      const lesson = course.curriculum.flatMap((ch) => ch.lessons).find((l) => l.id === effectiveLessonId);
      lessonTitle = lesson?.title;
      prompt = buildLessonQuizPrompt(lesson?.title || 'Bài học', textContent, course.title, course.level, candidateCount, blueprint, contextPack);
      retryPrompt = buildLessonQuizPrompt(lesson?.title || 'Bài học', compactContext(textContent, 1800), course.title, course.level, candidateCount, blueprint, contextPack);
    } else {
      prompt = buildFinalQuizPrompt(course.title, course.level, textContent, candidateCount, blueprint, contextPack);
      retryPrompt = buildFinalQuizPrompt(course.title, course.level, compactContext(textContent, 2200), candidateCount, blueprint, contextPack);
    }

    let quizQuestions: QuizQuestion[] = [];
    let qualityReport: QuizQualityReport = {
      expectedCount: effectiveCount, acceptedCount: 0, rejectedCount: 0,
      duplicateCount: 0, optionIssueCount: 0, genericCount: 0,
      answerDistribution: { '0': 0, '1': 0, '2': 0, '3': 0 }, warnings: [],
    };

    try {
      const { questions } = await generateQuizWithLLM(prompt, candidateCount, retryPrompt);
      const firstPass = evaluateAndSelectQuizQuestions(questions, effectiveCount);
      quizQuestions = firstPass.accepted as QuizQuestion[];
      qualityReport = firstPass.report;

      if (quizQuestions.length < effectiveCount) {
        const targetedRetryPrompt = `${retryPrompt}

QUALITY_RETRY:
- Previous accepted questions: ${quizQuestions.length}/${effectiveCount}.
- Avoid these issues: ${qualityReport.warnings.join(', ') || 'not enough course-specific questions'}.
- Generate fresh questions only; use different wording and balanced correctIndex values.`;
        const retry = await generateQuizWithLLM(targetedRetryPrompt, candidateCount);
        const secondPass = evaluateAndSelectQuizQuestions([...quizQuestions, ...retry.questions], effectiveCount);
        quizQuestions = secondPass.accepted as QuizQuestion[];
        qualityReport = {
          ...secondPass.report,
          warnings: Array.from(new Set([...qualityReport.warnings, ...secondPass.report.warnings])),
        };
      }

      if (quizQuestions.length < effectiveCount) {
        throw new HttpException(
          createErrorResponse('AI chưa tạo đủ câu hỏi đạt chuẩn từ ngữ cảnh hiện có. Vui lòng bổ sung nội dung bài học hoặc thử lại sau.', 422, traceId),
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) throw err;
      logger.warn({ err, traceId }, 'Quiz generation failed');
      const allowDemoFallback = AI_SERVICE_ENV.AI_DEMO_FALLBACK_QUIZ.toLowerCase() === 'true' && quizType === 'LESSON';

      if (allowDemoFallback) {
        const fallbackCount = Math.max(3, Math.min(5, effectiveCount));
        const keywords = extractKeywordsFromText(`${course.title} ${textContent}`, fallbackCount + 4);
        quizQuestions = buildStaticFallbackQuiz(course.title, lessonTitle, fallbackCount, keywords);
        const fallbackQuality = evaluateAndSelectQuizQuestions(quizQuestions, quizQuestions.length);
        quizQuestions = fallbackQuality.accepted as QuizQuestion[];
        qualityReport = {
          ...fallbackQuality.report,
          warnings: Array.from(new Set([...fallbackQuality.report.warnings, 'DEMO_FALLBACK_QUIZ'])),
        };
        if (quizQuestions.length < fallbackCount) quizQuestions = [];
      }

      if (quizQuestions.length === 0 && isGeminiRateLimitError(err)) {
        throw new HttpException(createErrorResponse('AI đang tạm hết quota. Vui lòng thử lại sau vài phút.', 429, traceId), HttpStatus.TOO_MANY_REQUESTS);
      }
      if (quizQuestions.length === 0 && quizType === 'FINAL_COURSE') {
        throw new HttpException(createErrorResponse('AI chưa tạo được bộ câu hỏi cuối khóa đạt chuẩn. Vui lòng thử lại sau hoặc đổi provider AI.', 503, traceId), HttpStatus.SERVICE_UNAVAILABLE);
      }
      if (quizQuestions.length === 0) {
        throw new HttpException(createErrorResponse('AI tạm thời không thể tạo quiz. Vui lòng thử lại sau.', 503, traceId), HttpStatus.SERVICE_UNAVAILABLE);
      }
    }

    const questionsClient: QuizQuestionClient[] = quizQuestions.map((q) => ({ question: q.question, options: q.options }));
    const correctData: QuizCorrectData[] = quizQuestions.map((q) => ({
      question: q.question, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation,
    }));
    const questionsHash = hashQuestions(quizQuestions);
    const expiresAt = new Date(Date.now() + QUIZ_SESSION_EXPIRY_MINUTES * 60 * 1000);

    const session = await this.prisma.aiQuizSession.create({
      data: {
        userId, courseId, lessonId: effectiveLessonId || null, quizType, status: 'PENDING',
        questionsHash,
        questions: questionsClient as unknown as Prisma.InputJsonValue,
        correctData: correctData as unknown as Prisma.InputJsonValue,
        contextSnapshot: {
          courseId, lessonId: effectiveLessonId ?? null, quizType,
          contextQuality: contextPack.coverage.quality, coverage: contextPack.coverage,
          lessonSummaries: contextPack.lessonSummaries, generatedAt: new Date().toISOString(),
        } as unknown as Prisma.InputJsonValue,
        blueprint: blueprint as unknown as Prisma.InputJsonValue,
        qualityReport: qualityReport as unknown as Prisma.InputJsonValue,
        totalQ: quizQuestions.length, expiresAt,
      },
    });

    logger.info({ userId, courseId, quizType, sessionId: session.id, traceId }, 'Quiz generated');
    return createSuccessResponse({
      sessionId: session.id, questions: questionsClient, totalQuestions: quizQuestions.length,
      expiresAt: expiresAt.toISOString(), contextQuality: contextPack.coverage.quality,
      coverage: contextPack.coverage, qualityReport, warnings: qualityReport.warnings,
    }, 'Quiz generated', traceId, 201);
  }

  async submitQuiz(body: any, userId: string, traceId: string) {
    const parsed = submitQuizSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0].message, 400, traceId), HttpStatus.BAD_REQUEST);
    }

    const { sessionId, answers } = parsed.data;

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.aiQuizSession.findUnique({ where: { id: sessionId } });
      if (!session) return { error: 'NOT_FOUND', code: 404, message: 'Quiz session not found' };
      if (session.userId !== userId) return { error: 'FORBIDDEN', code: 403, message: 'Forbidden' };
      if (session.status === 'SUBMITTED') return { error: 'ALREADY_SUBMITTED', code: 409, message: 'Quiz đã được nộp rồi.' };
      if (session.status === 'EXPIRED' || session.expiresAt < new Date()) return { error: 'EXPIRED', code: 410, message: 'Quiz đã hết hạn (30 phút). Vui lòng tạo quiz mới.' };
      if (answers.length !== session.totalQ) return { error: 'INVALID_ANSWER_COUNT', code: 400, message: 'Số câu trả lời không khớp với phiên quiz.' };

      const correctData = session.correctData as unknown as QuizCorrectData[];
      let correctCount = 0;
      const results = answers.map((answer, idx) => {
        const correct = correctData[idx]?.correctIndex ?? -1;
        const isCorrect = answer === correct;
        if (isCorrect) correctCount++;
        return {
          questionIndex: idx, question: correctData[idx]?.question || '',
          options: correctData[idx]?.options || [], selected: answer, correct,
          selectedAnswer: correctData[idx]?.options?.[answer] || '',
          correctAnswer: correctData[idx]?.options?.[correct] || '',
          isCorrect, explanation: correctData[idx]?.explanation || '',
        };
      });

      const score = Math.round((correctCount / session.totalQ) * 100);
      const passed = score >= QUIZ_PASS_SCORE;

      await tx.aiQuizSession.update({
        where: { id: sessionId },
        data: { status: 'SUBMITTED', score, correctQ: correctCount, submittedAt: new Date() },
      });

      logger.info({ userId, sessionId, score, passed, traceId }, 'Quiz submitted');
      return {
        error: null, score, correctQ: correctCount, totalQ: session.totalQ, passed, results,
        quizType: session.quizType, contextSnapshot: session.contextSnapshot, qualityReport: session.qualityReport,
      };
    });

    if (result.error) {
      throw new HttpException(createErrorResponse(result.message as string, result.code as number, traceId), result.code as number);
    }

    return createSuccessResponse({
      score: result.score, correctQ: result.correctQ, totalQ: result.totalQ, passed: result.passed,
      passScore: QUIZ_PASS_SCORE, results: result.results,
      contextSnapshot: result.contextSnapshot, qualityReport: result.qualityReport,
    }, 'Quiz submitted', traceId);
  }

  async getQuizHistory(query: any, userId: string, traceId: string) {
    const courseId = query.courseId as string | undefined;
    const quizType = query.quizType as string | undefined;
    const where: Record<string, unknown> = { userId, status: 'SUBMITTED' };
    if (courseId) where.courseId = courseId;
    if (quizType) where.quizType = quizType;

    const history = await this.prisma.aiQuizSession.findMany({
      where, orderBy: { submittedAt: 'desc' }, take: 50,
      select: { id: true, courseId: true, lessonId: true, quizType: true, score: true, totalQ: true, correctQ: true, submittedAt: true, createdAt: true },
    });

    return createSuccessResponse({ history }, 'OK', traceId);
  }

  async getLessonQuiz(lessonId: string, userId: string, traceId: string) {
    const session = await this.prisma.aiQuizSession.findFirst({
      where: { userId, lessonId, status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true, quizType: true },
    });
    return createSuccessResponse(session, 'OK', traceId);
  }

  async getCourseQuizStatus(courseId: string, userId: string, traceId: string) {
    const sessions = await this.prisma.aiQuizSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true },
    });
    const bestScore = sessions[0]?.score || 0;
    const passed = bestScore >= QUIZ_PASS_SCORE;
    return createSuccessResponse({
      bestScore, passed, attemptCount: sessions.length,
      passedAt: passed ? sessions[0]?.submittedAt : null,
    }, 'OK', traceId);
  }

  async checkQuizPassedInternal(query: any, traceId: string) {
    const userId = query.userId as string;
    const courseId = query.courseId as string;
    if (!userId || !courseId) {
      throw new HttpException(createErrorResponse('userId and courseId are required', 400, traceId), HttpStatus.BAD_REQUEST);
    }
    const sessions = await this.prisma.aiQuizSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      select: { score: true }, orderBy: { score: 'desc' },
    });
    const bestScore = sessions[0]?.score || 0;
    return createSuccessResponse({ passed: bestScore >= QUIZ_PASS_SCORE, bestScore, attemptCount: sessions.length }, 'OK', traceId);
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

  private async hasValidLessonQuizContext(lessonId: string, traceId: string): Promise<{
    available: boolean; reason?: string; textContent?: string;
    lessonContext?: Awaited<ReturnType<typeof fetchLessonAiContext>>;
  }> {
    const aiContext = await fetchLessonAiContext(lessonId, traceId);
    if (!aiContext) return { available: false, reason: 'COURSE_SERVICE_UNAVAILABLE' };
    if (!aiContext.available || aiContext.textContent.trim().length === 0) {
      return { available: false, reason: 'INSUFFICIENT_CONTENT', lessonContext: aiContext };
    }
    return { available: true, textContent: `[${aiContext.sourceType}]\n${aiContext.textContent}`, lessonContext: aiContext };
  }
}
