import { Controller, Delete, Get, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { createResponseAdapter, type Request, type RequestHandler } from './common/http.js';
import type { ApiResponse } from '@lms/types';
import * as adminHandlers from './controllers/admin.controller.js';
import * as categoryHandlers from './controllers/category.controller.js';
import * as chapterHandlers from './controllers/chapter.controller.js';
import * as courseHandlers from './controllers/course.controller.js';
import * as dlqHandlers from './controllers/dlq.controller.js';
import * as instructorHandlers from './controllers/instructor.controller.js';
import * as internalHandlers from './controllers/internal.controller.js';
import * as lessonHandlers from './controllers/lesson.controller.js';
import { AuthGuard, InternalGuard, RoleGuard, Roles } from './common/guards/request.guards.js';

@Controller()
export class CourseRoutesController {
  private dispatch(req: Request, handler: RequestHandler): unknown | Promise<unknown> {
    return handler(req, createResponseAdapter(req));
  }

  @Get(['health', 'livez', 'readyz'])
  health(): ApiResponse<{ service: string }> {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'course-service' },
      trace_id: '',
    };
    return response;
  }

  @Get('internal/courses/:id')
  @UseGuards(InternalGuard)
  getCourseByIdInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getCourseByIdInternal);
  }

  @Get('internal/courses/:id/curriculum')
  @UseGuards(InternalGuard)
  getCourseCurriculumInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getCourseCurriculumInternal);
  }

  @Get('internal/lessons/:id')
  @UseGuards(InternalGuard)
  getLessonByIdInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getLessonByIdInternal);
  }

  @Get('internal/instructors/:instructorId/courses')
  @UseGuards(InternalGuard)
  getInstructorCourseIdsInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getInstructorCourseIdsInternal);
  }

  @Get('internal/lessons/:id/ai-context-status')
  @UseGuards(InternalGuard)
  getLessonAiContextStatus(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getLessonAiContextStatus);
  }

  @Get('internal/lessons/:id/ai-context')
  @UseGuards(InternalGuard)
  getLessonAiContext(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getLessonAiContext);
  }

  @Get('internal/lessons/:id/transcript')
  @UseGuards(InternalGuard)
  getLessonTranscriptInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getLessonTranscript);
  }

  @Post('internal/lessons/:id/transcript/manual')
  @UseGuards(InternalGuard)
  createManualTranscriptInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.createManualTranscript);
  }

  @Post('internal/lessons/:id/transcript/subtitle')
  @UseGuards(InternalGuard)
  createSubtitleTranscriptInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.createSubtitleTranscript);
  }

  @Post('internal/lessons/:id/transcript/retry')
  @UseGuards(InternalGuard)
  retryTranscriptInternal(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.retryTranscript);
  }

  @Get('api/instructors/profile')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  getMyInstructorProfile(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, instructorHandlers.getMyInstructorProfile);
  }

  @Put('api/instructors/profile')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateMyInstructorProfile(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, instructorHandlers.updateMyInstructorProfile);
  }

  @Get('api/instructors')
  listInstructors(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, instructorHandlers.listInstructors);
  }

  @Get('api/instructors/:slug/courses')
  listInstructorCoursesBySlug(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, instructorHandlers.listInstructorCoursesBySlug);
  }

  @Get('api/instructors/:slug')
  getInstructorBySlug(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, instructorHandlers.getInstructorBySlug);
  }

  @Get('api/categories')
  listCategories(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, categoryHandlers.listCategories);
  }

  @Get('api/courses')
  listCourses(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.listCourses);
  }

  @Get('api/courses/:courseId/reviews')
  listCourseReviews(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.listCourseReviews);
  }

  @Get('api/courses/:courseId/reviews/stats')
  getCourseReviewStats(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getCourseReviewStats);
  }

  @Get('api/courses/:courseId/reviews/me')
  @UseGuards(AuthGuard)
  getMyCourseReview(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getMyCourseReview);
  }

  @Post('api/courses/:courseId/reviews')
  @UseGuards(AuthGuard)
  upsertCourseReview(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.upsertCourseReview);
  }

  @Get('api/courses/:slug')
  getCourseBySlug(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getCourseBySlug);
  }

  @Post('api/admin/categories')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  createAdminCategory(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, categoryHandlers.createCategory);
  }

  @Get('api/admin/courses')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  listAdminCourses(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.listAdminCourses);
  }

  @Patch('api/admin/courses/:id/status')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateCourseStatus(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.updateCourseStatus);
  }

  @Patch('api/admin/categories/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateCategory(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, categoryHandlers.updateCategory);
  }

  @Delete('api/admin/categories/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteCategory(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, categoryHandlers.deleteCategory);
  }

  @Get('api/admin/reviews')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  listAdminReviews(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.listAdminReviews);
  }

  @Patch('api/admin/reviews/:id/flag')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  flagReview(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.flagReview);
  }

  @Delete('api/admin/reviews/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteReview(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.deleteReview);
  }

  @Get('api/admin/failed-events/stats')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  getFailedEventStats(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, dlqHandlers.getFailedEventStats);
  }

  @Get('api/admin/failed-events')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  listFailedEvents(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, dlqHandlers.listFailedEvents);
  }

  @Get('api/admin/failed-events/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  getFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, dlqHandlers.getFailedEvent);
  }

  @Post('api/admin/failed-events/:id/retry')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  retryFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, dlqHandlers.retryFailedEvent);
  }

  @Patch('api/admin/failed-events/:id/resolve')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  resolveFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, dlqHandlers.resolveFailedEvent);
  }

  @Get('api/admin/stats')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  getAdminStats(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, adminHandlers.getAdminStats);
  }

  @Get('api/instructor/courses')
  @UseGuards(AuthGuard)
  getInstructorCourses(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getInstructorCourses);
  }

  @Get('api/instructor/courses/:id')
  @UseGuards(AuthGuard)
  getInstructorCourseById(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getInstructorCourseById);
  }

  @Get('api/instructor/courses/:id/publish-guard')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  getCoursePublishGuard(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getCoursePublishGuard);
  }

  @Get('api/instructor/courses/:id/certificate-templates')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  getCourseCertificateTemplates(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getCourseCertificateTemplates);
  }

  @Put('api/instructor/courses/:id/certificate-templates')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateCourseCertificateTemplates(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.updateCourseCertificateTemplates);
  }

  @Get('api/instructor/certificate-templates')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  listInstructorCertificateTemplates(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.listInstructorCertificateTemplates);
  }

  @Post('api/instructor/certificate-templates')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  createInstructorCertificateTemplate(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.createInstructorCertificateTemplate);
  }

  @Put('api/instructor/certificate-templates/:id')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateInstructorCertificateTemplate(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.updateInstructorCertificateTemplate);
  }

  @Delete('api/instructor/certificate-templates/:id')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteInstructorCertificateTemplate(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.deleteInstructorCertificateTemplate);
  }

  @Post('api/instructor/categories')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  createInstructorCategory(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, categoryHandlers.createCategory);
  }

  @Get('api/courses/:id/curriculum')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  getCourseCurriculum(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.getCourseCurriculum);
  }

  @Post('api/courses')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  createCourse(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.createCourse);
  }

  @Put('api/courses/:id')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateCourse(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.updateCourse);
  }

  @Post('api/courses/:id/publish')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  publishCourse(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.publishCourse);
  }

  @Delete('api/courses/:id')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteCourse(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, courseHandlers.deleteCourse);
  }

  @Post('api/courses/:courseId/chapters')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  createChapter(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, chapterHandlers.createChapter);
  }

  @Put('api/courses/:courseId/chapters/:chapterId')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateChapter(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, chapterHandlers.updateChapter);
  }

  @Delete('api/courses/:courseId/chapters/:chapterId')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteChapter(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, chapterHandlers.deleteChapter);
  }

  @Put('api/courses/:courseId/chapters/reorder')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  reorderChapters(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, chapterHandlers.reorderChapters);
  }

  @Post('api/courses/:courseId/chapters/:chapterId/lessons')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  createLesson(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, lessonHandlers.createLesson);
  }

  @Put('api/courses/:courseId/chapters/:chapterId/lessons/:lessonId')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  updateLesson(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, lessonHandlers.updateLesson);
  }

  @Delete('api/courses/:courseId/chapters/:chapterId/lessons/:lessonId')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RoleGuard)
  deleteLesson(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, lessonHandlers.deleteLesson);
  }

  @Get('api/lessons/:id/transcript')
  @UseGuards(AuthGuard)
  getLessonTranscript(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.getLessonTranscript);
  }

  @Post('api/lessons/:id/transcript/manual')
  @UseGuards(AuthGuard)
  createManualTranscript(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.createManualTranscript);
  }

  @Post('api/lessons/:id/transcript/subtitle')
  @UseGuards(AuthGuard)
  createSubtitleTranscript(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.createSubtitleTranscript);
  }

  @Post('api/lessons/:id/transcript/retry')
  @UseGuards(AuthGuard)
  retryTranscript(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalHandlers.retryTranscript);
  }

  @Get('api/lessons/:lessonId/playback')
  getLessonPlayback(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, lessonHandlers.getLessonPlayback);
  }
}
