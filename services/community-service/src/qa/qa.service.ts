import { Injectable, HttpStatus, HttpException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InternalApiService } from '../lib/internal-api.service';
import type { ApiResponse } from '@lms/types';
import { respond } from '../common/http';

function isAdmin(role?: string): boolean {
  return (role || '').toUpperCase() === 'ADMIN';
}

function isInstructor(role?: string): boolean {
  return (role || '').toUpperCase() === 'INSTRUCTOR';
}

@Injectable()
export class QaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly internalApi: InternalApiService,
  ) {}

  private async canInstructorAccessCourse(instructorId: string, courseId: string): Promise<boolean> {
    const courseIds = await this.internalApi.getInstructorCourseIds(instructorId);
    return courseIds.includes(courseId);
  }

  private async canViewQuestion(userId: string, role: string | undefined, question: { authorId: string; courseId: string }): Promise<boolean> {
    if (isAdmin(role)) return true;
    if (isInstructor(role)) return this.canInstructorAccessCourse(userId, question.courseId);
    if (question.authorId !== userId) return false;
    return this.internalApi.checkEnrollment(userId, question.courseId);
  }

  private async canAnswerQuestion(userId: string, role: string | undefined, courseId: string): Promise<boolean> {
    if (isAdmin(role)) return true;
    if (!isInstructor(role)) return false;
    return this.canInstructorAccessCourse(userId, courseId);
  }

  async listQuestions(
    viewerId: string,
    viewerRole: string,
    query: {
      page: number;
      limit: number;
      status: 'all' | 'unanswered' | 'resolved';
      sortBy: 'recent' | 'popular' | 'upvotes';
      courseId?: string;
      lessonId?: string;
      search?: string;
    },
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const skip = (query.page - 1) * query.limit;

    const instructorCourseIds: string[] | undefined = isInstructor(viewerRole)
      ? await this.internalApi.getInstructorCourseIds(viewerId)
      : undefined;

    const where: any = {};
    if (query.courseId) {
      where.courseId = query.courseId;
      if (isInstructor(viewerRole) && !instructorCourseIds?.includes(query.courseId)) {
        throw new HttpException(
          { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
          HttpStatus.FORBIDDEN,
        );
      }
      if (!isAdmin(viewerRole) && !isInstructor(viewerRole)) {
        const enrolled = await this.internalApi.checkEnrollment(viewerId, query.courseId);
        if (!enrolled) {
          throw new HttpException(
            {
              success: false,
              code: 403,
              message: 'Bạn cần ghi danh khóa học trước khi xem hỏi đáp.',
              data: null,
              trace_id: traceId,
            },
            HttpStatus.FORBIDDEN,
          );
        }
        where.authorId = viewerId;
      }
    } else if (isAdmin(viewerRole)) {
      // Admin sees all questions
    } else if (instructorCourseIds !== undefined) {
      where.courseId = instructorCourseIds.length > 0 ? { in: instructorCourseIds } : null;
    } else {
      where.authorId = viewerId;
    }
    if (query.lessonId) where.lessonId = query.lessonId;
    if (query.status === 'resolved') where.isResolved = true;
    if (query.status === 'unanswered') where.answers = { none: {} };
    if (query.search) where.title = { contains: query.search, mode: 'insensitive' };

    if (instructorCourseIds !== undefined && instructorCourseIds.length === 0 && !query.courseId) {
      return {
        success: true,
        code: 200,
        message: 'Questions fetched',
        data: { items: [], pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 } },
        trace_id: traceId,
      };
    }

    const orderBy: any =
      query.sortBy === 'popular' ? [{ viewCount: 'desc' }, { createdAt: 'desc' }]
        : query.sortBy === 'upvotes' ? [{ upvoteCount: 'desc' }, { createdAt: 'desc' }]
        : [{ createdAt: 'desc' }];

    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        skip,
        take: query.limit,
        orderBy,
        include: {
          _count: { select: { answers: true } },
        },
      }),
      this.prisma.question.count({ where }),
    ]);

    // Enrich course info
    const courseIds = [...new Set(items.map((i) => i.courseId).filter(Boolean))] as string[];
    const courseMap = new Map<string, { id: string; title: string; slug: string }>();
    for (const cid of courseIds) {
      const course = await this.internalApi.getCourseById(cid);
      if (course) courseMap.set(cid, { id: course.id, title: course.title, slug: course.slug });
    }

    // Enrich author info
    const authorIds = [...new Set(items.map((i) => i.authorId))];
    const nameMap = await this.internalApi.resolveUserNames(authorIds);

    const enriched: any[] = authorIds.map((uid) => {
      const info = nameMap.get(uid);
      return {
        id: uid,
        displayName: info?.name || info?.username || `Người dùng #${uid.slice(0, 6)}`,
        role: info?.role,
      };
    });
    const authorMap = new Map(enriched.map((a) => [a.id, a]));

    return {
      success: true,
      code: 200,
      message: 'Questions fetched',
      data: {
        items: items.map((q) => ({
          ...q,
          author: authorMap.get(q.authorId) || { id: q.authorId, displayName: `Người dùng #${q.authorId.slice(0, 6)}` },
          answerCount: q._count.answers,
          course: q.courseId ? (courseMap.get(q.courseId) || null) : null,
        })),
        pagination: { page: query.page, limit: query.limit, total, totalPages: Math.max(1, Math.ceil(total / query.limit)) },
      },
      trace_id: traceId,
    };
  }

  async createQuestion(
    userId: string,
    payload: { title: string; content: string; courseId: string; lessonId?: string | null },
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const enrolled = await this.internalApi.checkEnrollment(userId, payload.courseId);
    if (!enrolled) {
      throw new HttpException(
        {
          success: false,
          code: 403,
          message: 'Bạn cần ghi danh khóa học trước khi đặt câu hỏi.',
          data: null,
          trace_id: traceId,
        },
        HttpStatus.FORBIDDEN,
      );
    }

    const created = await this.prisma.question.create({
      data: {
        authorId: userId,
        title: payload.title,
        content: payload.content,
        courseId: payload.courseId,
        lessonId: payload.lessonId || null,
      },
    });

    return {
      success: true,
      code: 201,
      message: 'Question created',
      data: created,
      trace_id: traceId,
    };
  }

  async getQuestionDetail(questionId: string, viewerId: string, viewerRole: string, traceId: string): Promise<ApiResponse<any>> {
    const question = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: {
        answers: {
          orderBy: [{ isAccepted: 'desc' }, { upvoteCount: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!question) {
      throw new HttpException(
        { success: false, code: 404, message: 'Question not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }

    const allowed = await this.canViewQuestion(viewerId, viewerRole, question);
    if (!allowed) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.question.update({ where: { id: question.id }, data: { viewCount: { increment: 1 } } });

    // Enrich course info
    let course: { id: string; title: string; slug: string } | null = null;
    if (question.courseId) {
      const courseInfo = await this.internalApi.getCourseById(question.courseId);
      if (courseInfo) course = { id: courseInfo.id, title: courseInfo.title, slug: courseInfo.slug };
    }

    // Enrich lesson info
    let lesson: { id: string; title: string } | null = null;
    if (question.lessonId) {
      const lessonRow = await this.internalApi.getLessonById(question.lessonId);
      if (lessonRow) lesson = { id: lessonRow.id, title: lessonRow.title };
    }

    // Enrich author info
    const userIds = [question.authorId, ...question.answers.map((a) => a.authorId)];
    const nameMap = await this.internalApi.resolveUserNames(userIds);
    const enrichedAuthors: Record<string, { id: string; displayName: string; role?: string }> = {};
    for (const uid of userIds) {
      const info = nameMap.get(uid);
      enrichedAuthors[uid] = {
        id: uid,
        displayName: info?.name || info?.username || `Người dùng #${uid.slice(0, 6)}`,
        role: info?.role,
      };
    }

    const [votedQuestion, votedAnswerRows] = await Promise.all([
      viewerId ? this.prisma.questionUpvote.findUnique({ where: { questionId_userId: { questionId: question.id, userId: viewerId } } }) : null,
      viewerId ? this.prisma.answerUpvote.findMany({ where: { userId: viewerId, answerId: { in: question.answers.map((a) => a.id) } }, select: { answerId: true } }) : [],
    ]);
    const votedSet = new Set(votedAnswerRows.map((v) => v.answerId));

    return {
      success: true,
      code: 200,
      message: 'Question detail',
      data: {
        ...question,
        author: enrichedAuthors[question.authorId],
        course,
        lesson,
        upvotedByMe: Boolean(votedQuestion),
        answers: question.answers.map((a) => ({
          ...a,
          author: enrichedAuthors[a.authorId],
          upvotedByMe: votedSet.has(a.id),
        })),
      },
      trace_id: traceId,
    };
  }

  async updateQuestion(
    questionId: string,
    userId: string,
    role: string,
    payload: { title?: string; content?: string },
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (q.authorId !== userId && !isAdmin(role)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }
    const updated = await this.prisma.question.update({
      where: { id: questionId },
      data: { title: payload.title ?? q.title, content: payload.content ?? q.content },
    });
    return { success: true, code: 200, message: 'Updated', data: updated, trace_id: traceId };
  }

  async deleteQuestion(questionId: string, userId: string, role: string, traceId: string): Promise<ApiResponse<any>> {
    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (q.authorId !== userId && !isAdmin(role)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }
    await this.prisma.question.delete({ where: { id: questionId } });
    return { success: true, code: 200, message: 'Deleted', data: null, trace_id: traceId };
  }

  async createAnswer(
    questionId: string,
    userId: string,
    role: string,
    content: string,
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    const allowed = await this.canAnswerQuestion(userId, role, q.courseId);
    if (!allowed) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const answer = await this.prisma.answer.create({
      data: { questionId, authorId: userId, content },
    });
    return { success: true, code: 201, message: 'Answer created', data: answer, trace_id: traceId };
  }

  async acceptAnswer(questionId: string, answerId: string, userId: string, traceId: string): Promise<ApiResponse<any>> {
    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (q.authorId !== userId) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.$transaction([
      this.prisma.answer.updateMany({ where: { questionId }, data: { isAccepted: false } }),
      this.prisma.answer.update({ where: { id: answerId }, data: { isAccepted: true } }),
      this.prisma.question.update({ where: { id: questionId }, data: { isResolved: true } }),
    ]);
    return { success: true, code: 200, message: 'Answer accepted', data: { answerId }, trace_id: traceId };
  }

  async upvoteQuestion(questionId: string, userId: string, traceId: string): Promise<ApiResponse<any>> {
    const existing = await this.prisma.questionUpvote.findUnique({ where: { questionId_userId: { questionId, userId } } });
    if (existing) {
      await this.prisma.$transaction([
        this.prisma.questionUpvote.delete({ where: { id: existing.id } }),
        this.prisma.question.update({ where: { id: questionId }, data: { upvoteCount: { decrement: 1 } } }),
      ]);
      return { success: true, code: 200, message: 'Unvoted', data: { upvoted: false }, trace_id: traceId };
    }
    await this.prisma.$transaction([
      this.prisma.questionUpvote.create({ data: { questionId, userId } }),
      this.prisma.question.update({ where: { id: questionId }, data: { upvoteCount: { increment: 1 } } }),
    ]);
    return { success: true, code: 200, message: 'Upvoted', data: { upvoted: true }, trace_id: traceId };
  }

  async upvoteAnswer(answerId: string, userId: string, traceId: string): Promise<ApiResponse<any>> {
    const existing = await this.prisma.answerUpvote.findUnique({ where: { answerId_userId: { answerId, userId } } });
    if (existing) {
      await this.prisma.$transaction([
        this.prisma.answerUpvote.delete({ where: { id: existing.id } }),
        this.prisma.answer.update({ where: { id: answerId }, data: { upvoteCount: { decrement: 1 } } }),
      ]);
      return { success: true, code: 200, message: 'Unvoted', data: { upvoted: false }, trace_id: traceId };
    }
    await this.prisma.$transaction([
      this.prisma.answerUpvote.create({ data: { answerId, userId } }),
      this.prisma.answer.update({ where: { id: answerId }, data: { upvoteCount: { increment: 1 } } }),
    ]);
    return { success: true, code: 200, message: 'Upvoted', data: { upvoted: true }, trace_id: traceId };
  }

  async updateAnswer(answerId: string, userId: string, role: string, content: string, traceId: string): Promise<ApiResponse<any>> {
    const answer = await this.prisma.answer.findUnique({ where: { id: answerId } });
    if (!answer) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (answer.authorId !== userId && !isAdmin(role)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const updated = await this.prisma.answer.update({
      where: { id: answerId },
      data: { content },
    });

    return { success: true, code: 200, message: 'Updated', data: updated, trace_id: traceId };
  }

  async deleteAnswer(answerId: string, userId: string, role: string, traceId: string): Promise<ApiResponse<any>> {
    const answer = await this.prisma.answer.findUnique({ where: { id: answerId } });
    if (!answer) {
      throw new HttpException(
        { success: false, code: 404, message: 'Not found', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (answer.authorId !== userId && !isAdmin(role)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.answer.delete({ where: { id: answerId } });
    return { success: true, code: 200, message: 'Deleted', data: null, trace_id: traceId };
  }

  async getQuestionCount(viewerId: string, viewerRole: string, traceId: string): Promise<ApiResponse<any>> {
    let courseIds: string[] | undefined;

    if (isInstructor(viewerRole)) {
      courseIds = await this.internalApi.getInstructorCourseIds(viewerId);
    }

    const unresolvedWhere: any = {};
    if (courseIds !== undefined) {
      unresolvedWhere.courseId = courseIds.length > 0 ? { in: courseIds } : null;
    }

    const unansweredCount = await this.prisma.question.count({
      where: { ...unresolvedWhere, answers: { none: {} } },
    });

    return {
      success: true,
      code: 200,
      message: 'Count fetched',
      data: { unansweredCount },
      trace_id: traceId,
    };
  }

  async getInstructorCourses(viewerId: string, viewerRole: string, traceId: string): Promise<ApiResponse<any>> {
    if (!isInstructor(viewerRole)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const courseIds = await this.internalApi.getInstructorCourseIds(viewerId);
    const courses: { id: string; title: string; slug: string }[] = [];

    for (const cid of courseIds) {
      const course = await this.internalApi.getCourseById(cid);
      if (course) courses.push({ id: course.id, title: course.title, slug: course.slug });
    }

    return {
      success: true,
      code: 200,
      message: 'Instructor courses fetched',
      data: { courses },
      trace_id: traceId,
    };
  }

  async getCourseQuestions(
    courseId: string,
    viewerId: string,
    viewerRole: string,
    query: {
      page: number;
      limit: number;
      status: 'all' | 'unanswered' | 'resolved';
      sortBy: 'recent' | 'popular' | 'upvotes';
      lessonId?: string;
      search?: string;
    },
    traceId: string,
  ): Promise<ApiResponse<any>> {
    const skip = (query.page - 1) * query.limit;

    const where: any = { courseId };
    if (isInstructor(viewerRole)) {
      const allowed = await this.canInstructorAccessCourse(viewerId, courseId);
      if (!allowed) {
        throw new HttpException(
          { success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId },
          HttpStatus.FORBIDDEN,
        );
      }
    } else if (!isAdmin(viewerRole)) {
      const enrolled = await this.internalApi.checkEnrollment(viewerId, courseId);
      if (!enrolled) {
        throw new HttpException(
          {
            success: false,
            code: 403,
            message: 'Bạn cần ghi danh khóa học trước khi xem hỏi đáp.',
            data: null,
            trace_id: traceId,
          },
          HttpStatus.FORBIDDEN,
        );
      }
      where.authorId = viewerId;
    }
    if (query.status === 'resolved') where.isResolved = true;
    if (query.status === 'unanswered') where.answers = { none: {} };
    if (query.search) where.title = { contains: query.search, mode: 'insensitive' };

    if (query.lessonId) where.lessonId = query.lessonId;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [
          { isResolved: 'asc' }, // unanswered first
          { createdAt: 'desc' },
        ],
        include: { _count: { select: { answers: true } } },
      }),
      this.prisma.question.count({ where }),
    ]);

    const course = await this.internalApi.getCourseById(courseId);

    const authorIds = [...new Set(items.map((i) => i.authorId))];
    const nameMap = await this.internalApi.resolveUserNames(authorIds);

    const answerQuestionIds = items.map((q) => q.id);
    const latestAnswers = await this.prisma.answer.findMany({
      where: { questionId: { in: answerQuestionIds } },
      orderBy: { createdAt: 'asc' },
    });
    const latestAnswerMap = new Map<string, (typeof latestAnswers)[0]>();
    for (const a of latestAnswers) {
      if (!latestAnswerMap.has(a.questionId)) {
        latestAnswerMap.set(a.questionId, a);
      }
    }

    const latestAnswerAuthorIds = [...new Set(latestAnswers.map((a) => a.authorId))];
    const answerNameMap = await this.internalApi.resolveUserNames(latestAnswerAuthorIds);

    const upvotedQuestions = viewerId
      ? await this.prisma.questionUpvote.findMany({
          where: { questionId: { in: answerQuestionIds }, userId: viewerId },
          select: { questionId: true },
        })
      : [];
    const upvotedSet = new Set(upvotedQuestions.map((v) => v.questionId));

    return {
      success: true,
      code: 200,
      message: 'Course questions fetched',
      data: {
        items: items.map((q) => {
          const latest = latestAnswerMap.get(q.id);
          return {
            id: q.id,
            title: q.title,
            content: q.content,
            isResolved: q.isResolved,
            viewCount: q.viewCount,
            upvoteCount: q.upvoteCount,
            createdAt: q.createdAt,
            updatedAt: q.updatedAt,
            answerCount: q._count.answers,
            upvotedByMe: upvotedSet.has(q.id),
            author: {
              id: q.authorId,
              displayName: this.internalApi.getDisplayName(q.authorId, nameMap),
              role: nameMap.get(q.authorId)?.role,
            },
            latestAnswer: latest ? {
              id: latest.id,
              content: latest.content,
              createdAt: latest.createdAt,
              author: {
                id: latest.authorId,
                displayName: this.internalApi.getDisplayName(latest.authorId, answerNameMap),
                role: answerNameMap.get(latest.authorId)?.role,
              },
            } : null,
          };
        }),
        course: course ? { id: course.id, title: course.title, slug: course.slug } : null,
        pagination: { page: query.page, limit: query.limit, total, totalPages: Math.max(1, Math.ceil(total / query.limit)) },
      },
      trace_id: traceId,
    };
  }
}
