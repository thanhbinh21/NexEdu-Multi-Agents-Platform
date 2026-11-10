import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { Reflector } from '@nestjs/core';
import { RoleGuard } from '@lms/nestjs-common';
import { CourseController } from '../../src/modules/course/course.controller.js';
import { ChapterController } from '../../src/modules/curriculum/api/chapter.controller.js';
import { LessonController } from '../../src/modules/curriculum/api/lesson.controller.js';
import { InstructorController } from '../../src/modules/instructor/instructor.controller.js';
import { CategoryController } from '../../src/modules/category/category.controller.js';

describe('Creator authoring route role metadata', () => {
  const routes = [
    [CourseController, 'createCourse'],
    [CourseController, 'saveInstructorCourseDraft'],
    [CourseController, 'preflightCoursePublish'],
    [CourseController, 'publishCourse'],
    [ChapterController, 'createChapter'],
    [LessonController, 'createLesson'],
    [InstructorController, 'updateMyInstructorProfile'],
    [CategoryController, 'createInstructorCategory'],
  ] as const;

  for (const [controller, method] of routes) {
    it(`${controller.name}.${method} accepts Creator and rejects retired/learner roles`, () => {
      const handler = controller.prototype[method as keyof typeof controller.prototype];
      expect(handler, 'the production handler must exist').toBeTypeOf('function');
      const guard = new RoleGuard(new Reflector());
      const context = (role: string): any => ({
        getHandler: () => handler,
        getClass: () => controller,
        switchToHttp: () => ({
          getRequest: () => ({ headers: { 'x-user-id': 'creator-fixture', 'x-user-role': role } }),
          getResponse: () => ({ locals: {} }),
        }),
      });
      expect(guard.canActivate(context('CREATOR'))).toBe(true);
      expect(() => guard.canActivate(context('LEARNER'))).toThrow();
      expect(() => guard.canActivate(context('INSTRUCTOR'))).toThrow();
    });
  }
});
