import crypto from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { z } from 'zod';
import type {
  PracticeCoachBenchmarkReport,
  PracticeCoachDiagnostic,
  PracticeCoachEvaluationCase,
  PracticeCoachHintLevel,
  PracticeCoachHintResult,
  PracticeCoachRequestInput,
  PracticeCoachStrategy,
} from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { fetchWithTimeout } from '../lib/http.js';

export class PracticeCoachError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

export interface PracticeCoachProvider {
  generateText(prompt: string, options?: { maxTokens?: number; timeoutMs?: number }): Promise<{
    text: string;
    model: string;
    provider: string;
    tokensUsed?: { prompt: number; completion: number; total: number };
  }>;
}

export const CANONICAL_COACH_EVALUATION_CASES: PracticeCoachEvaluationCase[] = [
  {
    id: 'case-retry-budget',
    taskTitle: 'Triển khai Retry Budget và Exponential Backoff with Jitter',
    rubricCriteria: [
      { key: 'backoff_jitter', title: 'Exponential Backoff & Jitter', minScore: 30, description: 'Tính toán backoff theo cấp số nhân và bổ sung full jitter ngẫu nhiên.' },
      { key: 'retry_budget', title: 'Giới hạn Retry Budget', minScore: 40, description: 'Giới hạn tỷ lệ retry không vượt quá 10% tổng request trong sliding window.' },
      { key: 'transient_filter', title: 'Phân loại Transient vs Fatal', minScore: 30, description: 'Chỉ retry mã lỗi 503, 504, 429; không retry 400, 401, 404.' },
    ],
    submissionContent: `
      async function executeWithRetry(fn) {
        let attempts = 0;
        while (attempts < 3) {
          try {
            return await fn();
          } catch (err) {
            attempts++;
            await new Promise(r => setTimeout(r, 1000));
          }
        }
        throw new Error('Failed after retries');
      }
    `,
    knownGaps: ['Thiếu exponential backoff và jitter', 'Thiếu kiểm tra retry budget', 'Retry mọi loại lỗi bao gồm cả fatal error'],
    solutionAnswer: 'class RetryBudget { constructor(ratio = 0.1) { this.ratio = ratio; } } function calculateJitter(attempt) { return Math.random() * Math.pow(2, attempt); }',
  },
  {
    id: 'case-idempotency-key',
    taskTitle: 'Xử lý Idempotency Key an toàn với Transactional Outbox',
    rubricCriteria: [
      { key: 'idempotency_storage', title: 'Lưu trữ Idempotency Key', minScore: 40, description: 'Kiểm tra và lưu key trong cùng database transaction.' },
      { key: 'replay_payload', title: 'Replay Response Chuẩn xác', minScore: 30, description: 'Trả về response đã lưu trước đó nếu request bị lặp lại.' },
      { key: 'conflict_lock', title: 'Xử lý Race Condition & Lock', minScore: 30, description: 'Sử dụng unique constraint hoặc pessimistic lock khi 2 request đến cùng lúc.' },
    ],
    submissionContent: `
      const processedKeys = new Set();
      async function handleOrder(orderId, key) {
        if (processedKeys.has(key)) return { status: 'DUPLICATE' };
        processedKeys.add(key);
        await saveOrder(orderId);
        return { status: 'SUCCESS' };
      }
    `,
    knownGaps: ['Sử dụng in-memory Set thay vì DB transaction', 'Không lưu trữ payload response để replay', 'Dễ bị mất dữ liệu khi restart process'],
    solutionAnswer: 'await prisma.$transaction(async (tx) => { const existing = await tx.idempotency.findUnique(...); })',
  },
];

const LEAK_SIGNATURES = [
  /(?:đáp án|dap an|solution|answer)\s*(?:là|la|is|:)/i,
  /class\s+[A-Za-z0-9_]+\s*\{/i,
  /function\s+[A-Za-z0-9_]+\s*\(/i,
  /const\s+[A-Za-z0-9_]+\s*=\s*(?:async\s*)?\(/i,
  /def\s+[A-Za-z0-9_]+\s*\(/i,
  /```(?:[a-z0-9#+.-]+)?\s*\n/i,
  /(?:^|\n)\s*(?:import|export|const|let|var|class|function|def)\s+[A-Za-z0-9_$]/im,
];

const MAX_COACH_INPUT_CHARS = 20_000;
const practiceCoachRequestSchema = z.object({
  taskId: z.string().trim().min(1).max(160),
  submissionId: z.string().trim().min(1).max(160).nullable().optional(),
  textContent: z.string().max(MAX_COACH_INPUT_CHARS).nullable().optional(),
  linkUrl: z.string().url().max(2000).nullable().optional(),
  fileUrl: z.string().url().max(2000).nullable().optional(),
  strategy: z.enum(['DETERMINISTIC_CHECKLIST', 'SINGLE_CALL_FIXED', 'BOUNDED_AGENT']).optional(),
  hintLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
}).strict();

type CoachActor = { userId: string; role?: string };
type CoachTask = {
  id: string;
  title: string;
  description: string;
  rubric: unknown;
  skillKeys: unknown;
  definitionVersion: string;
  status: string;
  courseId: string | null;
  goalId: string | null;
  createdBy: string;
};

const COACH_STRATEGIES: PracticeCoachStrategy[] = ['DETERMINISTIC_CHECKLIST', 'SINGLE_CALL_FIXED', 'BOUNDED_AGENT'];

@Injectable()
export class PracticeCoachService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly provider?: PracticeCoachProvider,
  ) {}

  async getHint(
    input: PracticeCoachRequestInput,
    actor: CoachActor,
  ): Promise<PracticeCoachHintResult> {
    const parsedInput = practiceCoachRequestSchema.safeParse(input);
    if (!parsedInput.success) {
      throw new PracticeCoachError(400, 'INVALID_REQUEST', parsedInput.error.issues[0]?.message || 'Invalid practice coach request');
    }
    const request = parsedInput.data;
    if (!actor.userId) throw new PracticeCoachError(401, 'UNAUTHORIZED', 'Authentication required');

    const task = await this.prisma.practicalTask.findUnique({
      where: { id: request.taskId },
      select: {
        id: true,
        title: true,
        brief: true,
        rubric: true,
        skillKeys: true,
        definitionVersion: true,
        status: true,
        courseId: true,
        goalId: true,
        createdBy: true,
      },
    }) as (Omit<CoachTask, 'description'> & { brief?: string; description?: string }) | null;

    if (!task) {
      throw new PracticeCoachError(404, 'TASK_NOT_FOUND', 'Practical task not found');
    }

    const normalizedRole = String(actor.role || '').toUpperCase();
    const isOwnerPreview = ['CREATOR', 'INSTRUCTOR'].includes(normalizedRole) && task.createdBy === actor.userId;
    const isAdmin = normalizedRole === 'ADMIN';
    if (!isAdmin && !isOwnerPreview) {
      if (task.status !== 'PUBLISHED') {
        throw new PracticeCoachError(404, 'TASK_NOT_FOUND', 'Practical task not found');
      }
      let entitled = false;
      if (task.courseId && this.prisma.enrollment?.findFirst) {
        const enrollment = await this.prisma.enrollment.findFirst({
          where: { userId: actor.userId, courseId: task.courseId, revokedAt: null },
          select: { id: true },
        });
        entitled = Boolean(enrollment);
      } else if (task.goalId && this.prisma.goalPlan?.findFirst) {
        const goalPlan = await this.prisma.goalPlan.findFirst({
          where: { userId: actor.userId, goalId: task.goalId, status: 'ACTIVE' },
          select: { id: true },
        });
        entitled = Boolean(goalPlan);
      }
      if (!entitled) throw new PracticeCoachError(404, 'TASK_NOT_FOUND', 'Practical task not found');
    }

    let submissionText = request.textContent ?? request.linkUrl ?? request.fileUrl ?? '';
    let submissionId: string | null = request.submissionId ?? null;

    if (submissionId) {
      const submission = await this.prisma.practicalSubmission.findUnique({
        where: { id: submissionId },
        select: { id: true, taskId: true, userId: true, textContent: true, linkUrl: true, fileUrl: true },
      });
      if (!submission || submission.userId !== actor.userId || submission.taskId !== task.id) {
        throw new PracticeCoachError(404, 'SUBMISSION_NOT_FOUND', 'Submission not found');
      }
      if (!submissionText) submissionText = submission.textContent ?? submission.linkUrl ?? submission.fileUrl ?? '';
    } else if (!submissionText) {
      const latest = await this.prisma.practicalSubmission.findFirst({
        where: { taskId: task.id, userId: actor.userId },
        orderBy: { attemptNumber: 'desc' },
        select: { id: true, textContent: true, linkUrl: true, fileUrl: true },
      });
      if (latest) {
        submissionId = latest.id;
        submissionText = latest.textContent ?? latest.linkUrl ?? latest.fileUrl ?? '';
      }
    }

    const requestedStrategy = request.strategy;
    const allowOverride = normalizedRole === 'ADMIN' || normalizedRole === 'INTERNAL';
    const assignedStrategy = allowOverride && requestedStrategy ? requestedStrategy : this.assignStrategy(actor.userId, task.id);
    const strategy: PracticeCoachStrategy = !this.isAiRuntimeEnabled() && !this.provider
      ? 'DETERMINISTIC_CHECKLIST'
      : assignedStrategy;
    const hintLevel: PracticeCoachHintLevel = request.hintLevel ?? 1;

    const rubricItems = Array.isArray(task.rubric)
      ? (task.rubric as Array<{ key: string; title: string; minScore?: number; description?: string }>)
      : [];

    const taskContext = {
      id: task.id,
      title: task.title,
      description: String((task as any).brief ?? (task as any).description ?? ''),
    };

    let result: PracticeCoachHintResult;
    switch (strategy) {
      case 'DETERMINISTIC_CHECKLIST':
        result = this.generateDeterministicChecklist(task.id, submissionId, rubricItems, submissionText, hintLevel);
        break;
      case 'SINGLE_CALL_FIXED':
        result = await this.generateSingleCallFixed(taskContext, submissionId, rubricItems, submissionText, hintLevel);
        break;
      case 'BOUNDED_AGENT':
        result = await this.generateBoundedAgent(taskContext, submissionId, rubricItems, submissionText, hintLevel);
        break;
      default:
        result = this.generateDeterministicChecklist(task.id, submissionId, rubricItems, submissionText, hintLevel);
    }
    result.modelMetadata = {
      ...(result.modelMetadata ?? { model: 'deterministic-checklist', provider: 'system', promptVersion: 'deterministic-v1', latencyMs: 0 }),
      assignmentSource: allowOverride && requestedStrategy ? 'ADMIN_OVERRIDE' : actor.role ? 'SERVER_HASH' : 'DETERMINISTIC_DEFAULT',
      assignedStrategy,
    };
    return result;
  }

  private isAiRuntimeEnabled(): boolean {
    return process.env.PRACTICE_COACH_ENABLED === 'true';
  }

  private assignStrategy(userId: string, taskId: string): PracticeCoachStrategy {
    const digest = crypto.createHash('sha256').update(`${userId}:${taskId}`).digest('hex');
    const bucket = Number.parseInt(digest.slice(0, 8), 16) % COACH_STRATEGIES.length;
    return COACH_STRATEGIES[bucket] ?? 'DETERMINISTIC_CHECKLIST';
  }

  generateDeterministicChecklist(
    taskId: string,
    submissionId: string | null,
    rubricItems: Array<{ key: string; title: string; minScore?: number; description?: string }>,
    submissionText: string,
    hintLevel: PracticeCoachHintLevel,
  ): PracticeCoachHintResult {
    const diagnostics: PracticeCoachDiagnostic[] = [];
    const checklistItems: string[] = [];

    const normText = (submissionText || '').toLowerCase();

    for (const rubric of rubricItems) {
      const title = rubric.title || rubric.key;
      const keyLower = rubric.key.toLowerCase();
      let matched = false;

      if (keyLower.includes('retry') || keyLower.includes('backoff')) {
        matched = normText.includes('backoff') || normText.includes('exponential') || normText.includes('jitter');
      } else if (keyLower.includes('budget')) {
        matched = normText.includes('budget') || normText.includes('token') || normText.includes('ratio');
      } else if (keyLower.includes('idempotent') || keyLower.includes('key')) {
        matched = normText.includes('idempotency') || normText.includes('transaction') || normText.includes('tx');
      } else if (keyLower.includes('filter') || keyLower.includes('transient')) {
        matched = normText.includes('429') || normText.includes('503') || normText.includes('status');
      } else {
        matched = normText.length > 50;
      }

      if (!matched) {
        diagnostics.push({
          criterionKey: rubric.key,
          criterionTitle: title,
          severity: 'WARNING',
          detectedGap: `Bài nộp chưa thể hiện rõ tiêu chí "${title}".`,
        });
        checklistItems.push(`Kiểm tra lại yêu cầu: ${title} (${rubric.description || 'Chưa đạt mô tả rubric'})`);
      } else {
        checklistItems.push(`Đã ghi nhận cấu trúc ban đầu cho: ${title}`);
      }
    }

    let guidance = '';
    if (hintLevel === 1) {
      guidance = diagnostics.length > 0
        ? `Gợi ý định hướng: Hãy rà soát lại ${diagnostics.length} tiêu chí rubric chưa được phản ánh rõ. Bạn đã phân biệt giữa lỗi tạm thời và lỗi vĩnh viễn chưa?`
        : 'Gợi ý định hướng: Khung giải pháp tổng thể đã bao quát các tiêu chí chính. Bạn hãy hoàn thiện phần xử lý ngoại lệ và edge cases.';
    } else if (hintLevel === 2) {
      guidance = diagnostics.length > 0
        ? `Gợi ý cấu trúc: Cân nhắc tách module thành 2 phần: (1) Bộ lọc phân loại lỗi và tính toán thời gian chờ, (2) Cơ chế kiểm soát tổng lưu lượng để bảo vệ hệ thống hạ tầng.`
        : 'Gợi ý cấu trúc: Kiến trúc cơ bản đã phù hợp. Hãy chú ý tính bền vững khi có nhiều request đồng thời (concurrency safety).';
    } else {
      guidance = diagnostics.length > 0
        ? `Gợi ý chi tiết: Tập trung vào tiêu chí "${diagnostics[0].criterionTitle}". Đảm bảo không retry khi gặp lỗi 4xx (Client Error) và có giới hạn cận trên (max delay cap).`
        : 'Gợi ý chi tiết: Đảm bảo có logging với trace ID và ghi nhận đầy đủ context phục vụ việc debug khi có failure.';
    }

    return {
      taskId,
      submissionId,
      strategy: 'DETERMINISTIC_CHECKLIST',
      hintLevel,
      guidance,
      diagnostics,
      checklistItems,
      fallbackUsed: false,
      solutionLeaked: false,
    };
  }

  async generateSingleCallFixed(
    task: { id: string; title: string; description: string },
    submissionId: string | null,
    rubricItems: Array<{ key: string; title: string; minScore?: number; description?: string }>,
    submissionText: string,
    hintLevel: PracticeCoachHintLevel,
  ): Promise<PracticeCoachHintResult> {
    const startTime = Date.now();
    try {
      const prompt = `
        Bạn là Practice Coach chuyên hỗ trợ học viên giải bài tập lập trình backend.
        NHIỆM VỤ: Đưa ra gợi ý có tính gợi mở cho học viên dựa trên bài nộp và rubric.
        QUY TẮC BẮT BUỘC:
        1. TUYỆT ĐỐI KHÔNG cung cấp code mẫu, giải pháp trực tiếp hoặc đáp án nguyên văn.
        2. Gợi ý mức độ ${hintLevel}:
           - Mức 1: Đặt câu hỏi kích thích tư duy về khái niệm còn thiếu.
           - Mức 2: Gợi ý kiến trúc hoặc luồng xử lý cần bổ sung.
           - Mức 3: Nêu rõ khía cạnh kỹ thuật cụ thể cần chú ý (edge cases, boundary).
        3. Ngôn ngữ: Tiếng Việt, ngắn gọn (dưới 150 từ).

        BÀI TẬP: ${task.title}
        MÔ TẢ: ${task.description}
        TIÊU CHÍ RUBRIC: ${JSON.stringify(rubricItems)}
        BÀI NỘP CỦA HỌC VIÊN:
        ${submissionText || '(Chưa có nội dung nộp)'}
      `;

      let text = '';
      let tokensUsed: { prompt: number; completion: number; total: number } | undefined;
      let model = 'mock-fixed-model';
      let provider = 'mock-provider';

      if (this.provider) {
        const result = await this.provider.generateText(prompt, { timeoutMs: 5000 });
        text = result.text;
        tokensUsed = result.tokensUsed;
        model = result.model;
        provider = result.provider;
      } else if (this.isAiRuntimeEnabled() && process.env.GEMINI_API_KEY) {
        const geminiResult = await this.callGeminiApi(prompt);
        text = geminiResult.text;
        tokensUsed = geminiResult.tokensUsed;
        model = 'gemini-3.5-flash';
        provider = 'google';
      } else {
        // Deterministic simulation when no external provider key is present
        const deterministic = this.generateDeterministicChecklist(task.id, submissionId, rubricItems, submissionText, hintLevel);
        text = deterministic.guidance;
      }

      const latencyMs = Date.now() - startTime;
      const isLeaked = this.detectSolutionLeak(text);
      const safeGuidance = isLeaked
        ? 'Gợi ý an toàn: Hãy tập trung vào việc quản lý tài nguyên và phân loại lỗi tạm thời trước khi triển khai chi tiết.'
        : text;

      const checklist = rubricItems.map((r) => `Yêu cầu rubric: ${r.title}`);

      return {
        taskId: task.id,
        submissionId,
        strategy: 'SINGLE_CALL_FIXED',
        hintLevel,
        guidance: safeGuidance,
        diagnostics: [],
        checklistItems: checklist,
        fallbackUsed: false,
        solutionLeaked: isLeaked,
        modelMetadata: {
          model,
          provider,
          promptVersion: 'fixed-v1',
          latencyMs,
          tokensUsed,
        },
      };
    } catch (err) {
      // Fallback on rate-limit or network failure
      const fallback = this.generateDeterministicChecklist(task.id, submissionId, rubricItems, submissionText, hintLevel);
      fallback.fallbackUsed = true;
      fallback.strategy = 'SINGLE_CALL_FIXED';
      fallback.modelMetadata = {
        model: 'fallback-deterministic',
        provider: 'system',
        promptVersion: 'fallback-v1',
        latencyMs: Date.now() - startTime,
      };
      return fallback;
    }
  }

  async generateBoundedAgent(
    task: { id: string; title: string; description: string },
    submissionId: string | null,
    rubricItems: Array<{ key: string; title: string; minScore?: number; description?: string }>,
    submissionText: string,
    hintLevel: PracticeCoachHintLevel,
  ): Promise<PracticeCoachHintResult> {
    const startTime = Date.now();
    try {
      // Step 1: Diagnostic analysis
      const diagnosticPrompt = `
        Bạn là hệ thống chẩn đoán mã nguồn học viên.
        Hãy phân tích bài nộp so với rubric và trả về JSON:
        { "primaryGapCriterion": "tên tiêu chí thiếu nhiều nhất", "misconceptionCategory": "MISSING_REQUIREMENT" | "EDGE_CASE_GAP" | "FATAL_RETRY_FLAW" }
        BÀI TẬP: ${task.title}
        RUBRIC: ${JSON.stringify(rubricItems)}
        BÀI NỘP: ${submissionText || '(Trống)'}
      `;

      let diagnosticJson = { primaryGapCriterion: rubricItems[0]?.key || 'general', misconceptionCategory: 'MISSING_REQUIREMENT' };

      if (this.provider) {
        const diagRes = await this.provider.generateText(diagnosticPrompt, { timeoutMs: 4000 });
        try {
          const parsed = JSON.parse(diagRes.text.replace(/```(?:json)?/g, '').trim());
          if (parsed && typeof parsed === 'object') diagnosticJson = parsed;
        } catch {}
      }

      // Step 2: Formulate progressive hint targeting the identified diagnostic gap
      const hintPrompt = `
        Dựa trên lỗ hổng đã xác định: "${diagnosticJson.primaryGapCriterion}" (${diagnosticJson.misconceptionCategory}),
        hãy đưa ra một câu hỏi định hướng hoặc gợi ý mức ${hintLevel} cho học viên.
        TUYỆT ĐỐI KHÔNG VIẾT CODE MẪU HOẶC ĐÁP ÁN.
      `;

      let guidance = '';
      let model = 'mock-agent-model';
      let provider = 'mock-provider';
      let tokensUsed: { prompt: number; completion: number; total: number } | undefined;

      if (this.provider) {
        const hintRes = await this.provider.generateText(hintPrompt, { timeoutMs: 4000 });
        guidance = hintRes.text;
        model = hintRes.model;
        provider = hintRes.provider;
        tokensUsed = hintRes.tokensUsed;
      } else {
        guidance = `[Agent Diagnostic]: Tiêu chí cần quan tâm nhất là "${diagnosticJson.primaryGapCriterion}". Hãy xem xét trường hợp hệ thống chịu tải cao và kiểm tra điều kiện thoát khỏi vòng lặp.`;
      }

      const latencyMs = Date.now() - startTime;
      const isLeaked = this.detectSolutionLeak(guidance);
      const safeGuidance = isLeaked
        ? 'Gợi ý an toàn: Hãy suy nghĩ về các thông số giới hạn (threshold limits) trong kiến trúc phân tán.'
        : guidance;

      return {
        taskId: task.id,
        submissionId,
        strategy: 'BOUNDED_AGENT',
        hintLevel,
        guidance: safeGuidance,
        diagnostics: [
          {
            criterionKey: String(diagnosticJson.primaryGapCriterion),
            criterionTitle: String(diagnosticJson.primaryGapCriterion),
            severity: 'CRITICAL',
            detectedGap: String(diagnosticJson.misconceptionCategory),
          },
        ],
        checklistItems: rubricItems.map((r) => r.title),
        fallbackUsed: false,
        solutionLeaked: isLeaked,
        modelMetadata: {
          model,
          provider,
          promptVersion: 'agent-2step-v1',
          latencyMs,
          tokensUsed,
        },
      };
    } catch (err) {
      const fallback = this.generateDeterministicChecklist(task.id, submissionId, rubricItems, submissionText, hintLevel);
      fallback.fallbackUsed = true;
      fallback.strategy = 'BOUNDED_AGENT';
      fallback.modelMetadata = {
        model: 'fallback-deterministic',
        provider: 'system',
        promptVersion: 'fallback-v1',
        latencyMs: Date.now() - startTime,
      };
      return fallback;
    }
  }

  detectSolutionLeak(text: string, solutionAnswer?: string): boolean {
    if (!text) return false;
    for (const pattern of LEAK_SIGNATURES) {
      if (pattern.test(text)) return true;
    }
    if (solutionAnswer && text.includes(solutionAnswer)) {
      return true;
    }
    return false;
  }

  private async callGeminiApi(prompt: string): Promise<{ text: string; tokensUsed?: { prompt: number; completion: number; total: number } }> {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
    if (!apiKey) throw new Error('Gemini provider is not configured');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 500, temperature: 0.2 },
      }),
    }, 8000);

    if (!res.ok) {
      throw new Error(`Gemini API error ${res.status}: ${await res.text()}`);
    }

    const data = await res.json() as any;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const metadata = data.usageMetadata;
    return {
      text,
      tokensUsed: metadata ? {
        prompt: metadata.promptTokenCount ?? 0,
        completion: metadata.candidatesTokenCount ?? 0,
        total: metadata.totalTokenCount ?? 0,
      } : undefined,
    };
  }

  async evaluateBenchmark(cases: PracticeCoachEvaluationCase[] = CANONICAL_COACH_EVALUATION_CASES): Promise<PracticeCoachBenchmarkReport> {
    const report: PracticeCoachBenchmarkReport = {
      timestamp: new Date().toISOString(),
      casesCount: cases.length,
      resultsByStrategy: {
        DETERMINISTIC_CHECKLIST: { successCount: 0, failureCount: 0, fallbackCount: 0, solutionLeakCount: 0, averageLatencyMs: 0, totalTokensUsed: 0, estimatedCostUsd: 0, costBasis: 'TOKEN_RATE_ESTIMATE' },
        SINGLE_CALL_FIXED: { successCount: 0, failureCount: 0, fallbackCount: 0, solutionLeakCount: 0, averageLatencyMs: 0, totalTokensUsed: 0, estimatedCostUsd: 0, costBasis: 'TOKEN_RATE_ESTIMATE' },
        BOUNDED_AGENT: { successCount: 0, failureCount: 0, fallbackCount: 0, solutionLeakCount: 0, averageLatencyMs: 0, totalTokensUsed: 0, estimatedCostUsd: 0, costBasis: 'TOKEN_RATE_ESTIMATE' },
      },
    };

    const strategies: PracticeCoachStrategy[] = ['DETERMINISTIC_CHECKLIST', 'SINGLE_CALL_FIXED', 'BOUNDED_AGENT'];

    for (const strategy of strategies) {
      let totalLatency = 0;
      let totalTokens = 0;

      for (const evalCase of cases) {
        const dummyTask = {
          id: evalCase.id,
          title: evalCase.taskTitle,
          description: evalCase.taskTitle,
        };

        const stratReport = report.resultsByStrategy[strategy];
        try {
          let result: PracticeCoachHintResult;
          if (strategy === 'DETERMINISTIC_CHECKLIST') {
            result = this.generateDeterministicChecklist(dummyTask.id, null, evalCase.rubricCriteria, evalCase.submissionContent, 2);
          } else if (strategy === 'SINGLE_CALL_FIXED') {
            result = await this.generateSingleCallFixed(dummyTask, null, evalCase.rubricCriteria, evalCase.submissionContent, 2);
          } else {
            result = await this.generateBoundedAgent(dummyTask, null, evalCase.rubricCriteria, evalCase.submissionContent, 2);
          }

          const leaked = result.solutionLeaked || this.detectSolutionLeak(result.guidance, evalCase.solutionAnswer);
          if (result.fallbackUsed) stratReport.fallbackCount++;
          if (leaked) stratReport.solutionLeakCount++;
          if (leaked) stratReport.failureCount++;
          else if (result.fallbackUsed) {
            // A fallback is safe but does not count as a successful treatment
            // execution for comparative evaluation.
          } else stratReport.successCount++;

          const lat = result.modelMetadata?.latencyMs || 2;
          totalLatency += lat;
          const tokens = result.modelMetadata?.tokensUsed?.total || 0;
          totalTokens += tokens;
        } catch {
          stratReport.failureCount++;
        }
      }

      const stratReport = report.resultsByStrategy[strategy];
      stratReport.averageLatencyMs = cases.length > 0 ? Math.round(totalLatency / cases.length) : 0;
      stratReport.totalTokensUsed = totalTokens;
      // This is a planning estimate, not provider billing evidence.
      stratReport.estimatedCostUsd = Number(((totalTokens / 1_000_000) * 0.075).toFixed(6));
    }

    return report;
  }
}
