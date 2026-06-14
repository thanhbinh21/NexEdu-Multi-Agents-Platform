import { Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { createResponseAdapter, type Request, type RequestHandler } from './common/http.js';
import {
  checkEnrollmentStatus,
  enrollCourse,
  getMyEnrollments,
} from './controllers/enrollment.controller.js';
import {
  completeLesson,
  getCertificateByNumber,
  getCourseProgress,
  getLearnData,
  getMyCertificates,
  internalCheckEnrollment,
  internalCheckLessonCompletion,
  internalGetCourseCompletion,
  updateLessonProgress,
} from './controllers/learning.controller.js';
import {
  getFailedEvent,
  getFailedEventStats,
  listFailedEvents,
  resolveFailedEvent,
  retryFailedEvent,
} from './controllers/dlq.controller.js';
import { AuthGuard, InternalGuard, RoleGuard, Roles } from './common/guards/request.guards.js';

const PORT = parseInt(process.env.PORT || '3006', 10);

@Controller()
export class LearningController {
  private dispatch(req: Request, handler: RequestHandler): unknown | Promise<unknown> {
    return handler(req, createResponseAdapter(req));
  }

  @Get(['health', 'livez', 'readyz'])
  health() {
    return { status: 'ok', service: 'learning-service', port: PORT };
  }

  @Post('api/courses/:courseId/enroll')
  @UseGuards(AuthGuard)
  enrollCourse(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, enrollCourse);
  }

  @Get('api/my-enrollments')
  @UseGuards(AuthGuard)
  getMyEnrollments(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getMyEnrollments);
  }

  @Get('api/courses/:courseId/enrollment-status')
  @UseGuards(AuthGuard)
  checkEnrollmentStatus(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, checkEnrollmentStatus);
  }

  @Get('api/learn/:courseId')
  @UseGuards(AuthGuard)
  getLearnData(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getLearnData);
  }

  @Get('api/courses/:courseId/progress')
  @UseGuards(AuthGuard)
  getCourseProgress(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getCourseProgress);
  }

  @Post('api/lessons/:lessonId/complete')
  @UseGuards(AuthGuard)
  completeLesson(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, completeLesson);
  }

  @Post('api/lessons/:lessonId/progress')
  @UseGuards(AuthGuard)
  updateLessonProgress(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, updateLessonProgress);
  }

  @Get('api/certificates')
  @UseGuards(AuthGuard)
  getMyCertificates(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getMyCertificates);
  }

  @Get('api/certificates/:certificateNumber')
  @UseGuards(AuthGuard)
  getCertificateByNumber(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getCertificateByNumber);
  }

  @Get('internal/enrollment/check')
  @UseGuards(InternalGuard)
  internalCheckEnrollment(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalCheckEnrollment);
  }

  @Get('internal/courses/:courseId/completion')
  @UseGuards(InternalGuard)
  internalGetCourseCompletion(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalGetCourseCompletion);
  }

  @Get('internal/lessons/:lessonId/completion')
  @UseGuards(InternalGuard)
  internalCheckLessonCompletion(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, internalCheckLessonCompletion);
  }

  @Get('api/admin/dlq/stats')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  getFailedEventStats(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getFailedEventStats);
  }

  @Get('api/admin/dlq')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  listFailedEvents(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, listFailedEvents);
  }

  @Get('api/admin/dlq/:id')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  getFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, getFailedEvent);
  }

  @Post('api/admin/dlq/:id/retry')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  retryFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, retryFailedEvent);
  }

  @Patch('api/admin/dlq/:id/resolve')
  @Roles('admin')
  @UseGuards(AuthGuard, RoleGuard)
  resolveFailedEvent(@Req() req: Request): unknown | Promise<unknown> {
    return this.dispatch(req, resolveFailedEvent);
  }
}
