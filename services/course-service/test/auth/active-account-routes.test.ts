import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { CourseController } from '../../src/course/course.controller.js';
import { GoalPackController } from '../../src/goal-pack/goal-pack.controller.js';
import { InstructorController } from '../../src/instructor/instructor.controller.js';

function hasGuardAfterAuth(controller: Function, method: string, guard: Function): boolean {
  const handler = (controller as any).prototype[method];
  const guards: Function[] = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
  return guards.indexOf(guard) > guards.indexOf(AuthGuard);
}

describe('Course active-account route boundary', () => {
  it('checks the account on Instructor profile and private course authoring routes', () => {
    expect([
      hasGuardAfterAuth(InstructorController, 'getMyInstructorProfile', ActiveAccountGuard),
      hasGuardAfterAuth(InstructorController, 'updateMyInstructorProfile', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'getInstructorCourses', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'getInstructorCourseById', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'listInstructorCertificateTemplates', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'createInstructorCertificateTemplate', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'updateInstructorCertificateTemplate', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'deleteInstructorCertificateTemplate', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'getCourseCertificateTemplates', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'updateCourseCertificateTemplates', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'getCoursePublishGuard', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'preflightCoursePublish', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'getCourseCurriculum', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'createCourse', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'updateCourse', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'publishCourse', ActiveAccountGuard),
      hasGuardAfterAuth(CourseController, 'deleteCourse', ActiveAccountGuard),
    ]).toEqual(Array(17).fill(true));
  });

  it('checks the account on every Auth-protected GoalPack route', () => {
    const routes = [
      'createPack', 'listCreatorDraftPacks', 'getCreatorDraft', 'createCreatorDraft', 'updateCreatorDraft',
      'preflightCreatorDraft', 'listAdminPacks', 'getAdminFoundationDraft', 'createAdminFoundationDraft',
      'updateAdminFoundationDraft', 'reviewAdminFoundationDraft', 'withdrawAdminFoundationVersion',
      'restoreAdminFoundationVersion', 'exportAdminFoundationPack', 'publishPack', 'listPublishedPacks',
      'getPublishedPack', 'getLearningUnit',
    ];

    expect(routes.map((route) => hasGuardAfterAuth(GoalPackController, route, ActiveAccountGuard)))
      .toEqual(Array(routes.length).fill(true));
  });

  it('leaves public GoalPack and learner review routes outside the account gate', () => {
    expect(hasGuardAfterAuth(GoalPackController, 'listPublicPacks', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(GoalPackController, 'getPublicPack', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(GoalPackController, 'getPublicLearningUnit', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(CourseController, 'getMyCourseReview', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(CourseController, 'upsertCourseReview', ActiveAccountGuard)).toBe(false);
  });
});
