import { GUARDS_METADATA, MODULE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { CourseController } from '../../src/modules/course/course.controller.js';
import { ChapterController } from '../../src/modules/curriculum/api/chapter.controller.js';
import { CurriculumModule } from '../../src/modules/curriculum/curriculum.module.js';
import { ChapterService } from '../../src/modules/curriculum/application/chapter.service.js';
import { GoalPackController } from '../../src/modules/legacy-compat/goal-pack/goal-pack.controller.js';
import { InstructorController } from '../../src/modules/instructor/instructor.controller.js';
import { LessonController } from '../../src/modules/curriculum/api/lesson.controller.js';
import { LessonService } from '../../src/modules/curriculum/application/lesson.service.js';
import { AdminController } from '../../src/modules/admin/admin.controller.js';
import { AdminModule } from '../../src/modules/admin/admin.module.js';
import { CategoryController } from '../../src/modules/category/category.controller.js';
import { CategoryModule } from '../../src/modules/category/category.module.js';
import { TechnologyController } from '../../src/modules/technology/technology.controller.js';
import { TechnologyModule } from '../../src/modules/technology/technology.module.js';

function hasGuardAfterAuth(controller: Function, method: string, guard: Function): boolean {
  const handler = (controller as any).prototype[method];
  const classGuards: Function[] = Reflect.getMetadata(GUARDS_METADATA, controller) ?? [];
  const methodGuards: Function[] = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
  const guards = [...classGuards, ...methodGuards];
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

  it('checks the account on every protected lesson authoring route', () => {
    const routes = ['createLesson', 'updateLesson', 'deleteLesson', 'reorderLessons'];
    expect(routes.map((route) => hasGuardAfterAuth(LessonController, route, ActiveAccountGuard)))
      .toEqual(Array(routes.length).fill(true));
    expect(Reflect.getMetadata('providers', CurriculumModule)).toContain(ActiveAccountGuard);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CurriculumModule)).toEqual(expect.arrayContaining([LessonService]));
  });

  it('checks the account on every protected chapter authoring route', () => {
    const routes = ['createChapter', 'updateChapter', 'deleteChapter', 'reorderChapters'];
    expect(routes.map((route) => hasGuardAfterAuth(ChapterController, route, ActiveAccountGuard)))
      .toEqual(Array(routes.length).fill(true));
    expect(Reflect.getMetadata('providers', CurriculumModule)).toContain(ActiveAccountGuard);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CurriculumModule)).toEqual(expect.arrayContaining([ChapterService]));
    expect(Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, CurriculumModule)).toEqual(expect.arrayContaining([ChapterController, LessonController]));
  });

  it('checks the account on Admin moderation routes', () => {
    expect(hasGuardAfterAuth(AdminController, 'listAdminCourses', ActiveAccountGuard)).toBe(true);
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AdminModule)).toContain(ActiveAccountGuard);
  });

  it('checks the account on every protected category mutation', () => {
    const routes = ['createCategory', 'updateCategory', 'deleteCategory', 'createInstructorCategory'];
    expect(routes.map((route) => hasGuardAfterAuth(CategoryController, route, ActiveAccountGuard)))
      .toEqual(Array(routes.length).fill(true));
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, CategoryModule)).toContain(ActiveAccountGuard);
  });

  it('checks the account on every protected Technology Opportunity route', () => {
    const routes = [
      'mine', 'authoringOptions', 'sources', 'updateSource', 'refreshSources',
      'hide', 'restore', 'create', 'update', 'publish',
    ];
    expect(routes.map((route) => hasGuardAfterAuth(TechnologyController, route, ActiveAccountGuard)))
      .toEqual(Array(routes.length).fill(true));
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, TechnologyModule)).toContain(ActiveAccountGuard);
  });

  it('leaves public GoalPack and learner review routes outside the account gate', () => {
    expect(hasGuardAfterAuth(GoalPackController, 'listPublicPacks', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(GoalPackController, 'getPublicPack', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(GoalPackController, 'getPublicLearningUnit', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(CourseController, 'getMyCourseReview', ActiveAccountGuard)).toBe(false);
    expect(hasGuardAfterAuth(CourseController, 'upsertCourseReview', ActiveAccountGuard)).toBe(false);
  });
});
