import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssessmentAttemptService } from '../../src/modules/assessment/assessment-attempt.service.js';
import { AssessmentAttemptController, AssessmentAuthoringController } from '../../src/modules/assessment/assessment.controller.js';

const attemptService = {
  startAttempt: vi.fn(),
  saveAnswer: vi.fn(),
  submitAttempt: vi.fn(),
  createAssessment: vi.fn(),
  publishAssessment: vi.fn(),
};

// This HTTP contract test isolates controller serialization and Nest's route status
// from the auth service; production guard behavior is covered by its own tests.
Reflect.defineMetadata(GUARDS_METADATA, [], AssessmentAttemptController);
Reflect.defineMetadata(GUARDS_METADATA, [], AssessmentAuthoringController);

class AssessmentHttpTestModule {}
Module({
  controllers: [AssessmentAttemptController, AssessmentAuthoringController],
  providers: [{ provide: AssessmentAttemptService, useValue: attemptService }],
})(AssessmentHttpTestModule);

describe('Assessment HTTP response contract', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await NestFactory.create(AssessmentHttpTestModule, { logger: false });
    app.use((request: Request, _response: Response, next: NextFunction) => {
      Object.assign(request, {
        userId: 'learner-test-id',
        userRole: 'learner',
        user: { userId: 'learner-test-id', userRole: 'learner' },
      });
      next();
    });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    attemptService.startAttempt.mockReset().mockResolvedValue({ id: 'attempt-id' });
    attemptService.saveAnswer.mockReset().mockResolvedValue({ id: 'attempt-id', revision: 1 });
    attemptService.submitAttempt.mockReset().mockResolvedValue({ id: 'attempt-id', status: 'SUBMITTED' });
    attemptService.createAssessment.mockReset().mockResolvedValue({ id: 'assessment-id' });
    attemptService.publishAssessment.mockReset().mockResolvedValue({ id: 'assessment-version-id', status: 'PUBLISHED' });
  });

  it('keeps the start-attempt HTTP 201 status and ApiResponse code aligned', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/assessment-attempts/start')
      .set('x-trace-id', 'trace-attempt-start')
      .send({ assessmentVersionId: 'assessment-version-id' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, code: 201, trace_id: 'trace-attempt-start' });
    expect(attemptService.startAttempt).toHaveBeenCalledWith('learner-test-id', 'assessment-version-id', false);
  });

  it('keeps the save-answer HTTP 201 status and ApiResponse code aligned', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/assessment-attempts/attempt-id/answers')
      .set('x-trace-id', 'trace-attempt-answer')
      .send({ itemKey: 'Q1', selectedKey: 'A', revision: 0 });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, code: 201, trace_id: 'trace-attempt-answer' });
    expect(attemptService.saveAnswer).toHaveBeenCalledWith('learner-test-id', 'attempt-id', {
      itemKey: 'Q1',
      selectedKey: 'A',
      revision: 0,
    });
  });

  it('keeps the submit-attempt HTTP 201 status and ApiResponse code aligned', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/assessment-attempts/attempt-id/submit')
      .set('x-trace-id', 'trace-attempt-submit');

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, code: 201, trace_id: 'trace-attempt-submit' });
    expect(attemptService.submitAttempt).toHaveBeenCalledWith('learner-test-id', 'attempt-id', 'trace-attempt-submit');
  });

  it('keeps the create-assessment HTTP 201 status and ApiResponse code aligned', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/assessments')
      .set('x-trace-id', 'trace-assessment-create')
      .send({
        courseId: 'course-id',
        title: 'Completion check',
        items: [{
          itemKey: 'Q1',
          prompt: 'What should an owner check before mutating a resource?',
          choices: [{ key: 'A', text: 'Authenticated ownership' }, { key: 'B', text: 'A trusted URL' }],
          correctKey: 'A',
        }],
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, code: 201, trace_id: 'trace-assessment-create' });
    expect(attemptService.createAssessment).toHaveBeenCalledWith(
      'learner-test-id',
      'learner',
      expect.objectContaining({ courseId: 'course-id', title: 'Completion check' }),
    );
  });

  it('keeps the publish-assessment HTTP 201 status and ApiResponse code aligned', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/assessments/assessment-id/publish')
      .set('x-trace-id', 'trace-assessment-publish')
      .send({ expectedUpdatedAt: '2026-10-13T00:00:00.000Z' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ success: true, code: 201, trace_id: 'trace-assessment-publish' });
    expect(attemptService.publishAssessment).toHaveBeenCalledWith(
      'learner-test-id',
      'learner',
      'assessment-id',
      '2026-10-13T00:00:00.000Z',
    );
  });
});
