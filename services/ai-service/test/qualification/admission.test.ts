import { describe, expect, it, vi } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { createQualificationAdmission } from '../../src/qualification/admission.js';
import { parseQualificationManifest } from '../../src/qualification/qualification-runtime.js';

function manifest() {
  return parseQualificationManifest(JSON.stringify({ version: 1, mode: 'CHECK', scope: 'OPERATOR_ONLY',
    runId: '99999999-9999-4999-8999-999999999999', actorId: 'learner-1',
    requestIds: { conversationCreate: '11111111-1111-4111-8111-111111111111', companion: [
      '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'], operator: '44444444-4444-4444-8444-444444444444' },
    admissions: { operator: { kind: 'GOAL_TO_SKILLS', requestId: '44444444-4444-4444-8444-444444444444', goal: 'Tôi muốn học SQL',
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } } },
    limits: { maxPhysicalCalls: 2, maxOperatorCalls: 1, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 } }));
}

describe('qualification admission through Kong (synthetic HTTP)', () => {
  it('submits only the snapshotted clarification answer with the observed task revision', async () => {
    const input = manifest();
    input.operatorDialogue = { replies: [{ requestId: input.runId, answer: 'PostgreSQL, beginner, four hours weekly.' }] };
    const calls: any[] = [];
    const send = vi.fn(async (url: any, init: any) => { calls.push([url, init]); return new Response(JSON.stringify({ success: true, data: {} })); });
    const client = createQualificationAdmission(input, 'fixture-token', send);
    input.operatorDialogue.replies[0]!.answer = 'changed';
    await client.reply(input.requestIds.operator, 0, 7);
    expect(calls[0][0]).toBe('http://127.0.0.1:8000/learning/api/learning-operator/tasks/44444444-4444-4444-8444-444444444444/input');
    expect(JSON.parse(Buffer.from(calls[0][1].body).toString('utf8'))).toEqual({ requestId: input.runId, expectedTaskRevision: 7,
      answer: 'PostgreSQL, beginner, four hours weekly.' });
    await expect(client.reply(input.requestIds.operator, 0, 8)).rejects.toThrow();
    expect(send).toHaveBeenCalledOnce();
  });
  it('uses the Learning gateway prefix for conversation and turn admissions too', async () => {
    const input = manifest();
    delete input.scope;
    input.admissions!.conversation = { requestId: input.requestIds.conversationCreate,
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
    input.admissions!.companion = input.requestIds.companion.map(requestId => ({ requestId, expectedRevision: 1, text: 'SQL JOIN' })) as any;
    const send = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 202 }));
    const admit = createQualificationAdmission(input, 'fixture-token', send);
    await admit('conversation', undefined, false);
    await admit('companion:0', input.runId, false);
    await admit('companion:1', input.runId, false);
    expect(send.mock.calls.map(call => (call as any)[0])).toEqual([
      'http://127.0.0.1:8000/learning/api/learning-companion/conversations',
      'http://127.0.0.1:8000/learning/api/learning-companion/conversations/99999999-9999-4999-8999-999999999999/turns',
      'http://127.0.0.1:8000/learning/api/learning-companion/conversations/99999999-9999-4999-8999-999999999999/turns',
    ]);
  });
  it('keeps the original UTF-8 payload, request and consent despite caller mutation', async () => {
    const input = manifest();
    const send = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 202 }));
    const admit = createQualificationAdmission(input, 'fixture-token', send);
    (input.admissions!.operator as any).goal = 'changed';
    input.admissions!.operator.consent!.profileVersion = 'changed';
    await admit('operator', undefined, false);
    const [url, init] = send.mock.calls[0] as any;
    expect(url).toBe('http://127.0.0.1:8000/learning/api/learning-operator/tasks');
    expect(init.headers['Content-Type']).toBe('application/json; charset=utf-8');
    expect(JSON.parse(Buffer.from(init.body).toString('utf8'))).toEqual({ kind: 'GOAL_TO_SKILLS',
      requestId: '44444444-4444-4444-8444-444444444444', goal: 'Tôi muốn học SQL',
      consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } });
  });

  it('denies Operator admission while any Companion turn is active, before HTTP', async () => {
    const send = vi.fn();
    const admit = createQualificationAdmission(manifest(), 'fixture-token', send);
    await expect(admit('operator', undefined, true)).rejects.toThrow('QUALIFICATION_COMPANION_ACTIVE');
    expect(send).not.toHaveBeenCalled();
    await expect(admit('companion:0', undefined, false)).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it('stops on admission 429 without automatic retry or exposing backend payload', async () => {
    const send = vi.fn(async () => new Response('sensitive backend exception', { status: 429 }));
    await expect(createQualificationAdmission(manifest(), 'fixture-token', send)('operator', undefined, false))
      .rejects.toThrow('QUALIFICATION_ADMISSION_FAILED');
    expect(send).toHaveBeenCalledOnce();
  });
  it('sends one exact draft cancellation for the manifest-bound task', async () => {
    const input = manifest();
    input.mode = 'LIVE';
    input.operatorDialogue = { replies: [] };
    input.draftCancel = { requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
    input.resources = { taskId: deriveAgentTaskId(input.actorId, input.requestIds.operator) };
    input.allowance = { id: 'draft-cancel', maxPhysicalCalls: input.limits.maxPhysicalCalls };
    const calls: any[] = [];
    const send = vi.fn(async (url: any, init: any) => { calls.push([url, init]); return new Response(JSON.stringify({ success: true, data: {} })); });
    const client = createQualificationAdmission(input, 'fixture-token', send);
    await client.cancel(input.resources.taskId, 5);
    expect(calls[0][0]).toBe(`http://127.0.0.1:8000/learning/api/learning-operator/tasks/${input.resources.taskId}/cancel`);
    expect(JSON.parse(Buffer.from(calls[0][1].body).toString('utf8'))).toEqual({ requestId: input.draftCancel.requestId, expectedTaskRevision: 5 });
    await expect(client.cancel(input.resources.taskId, 6)).rejects.toThrow('QUALIFICATION_DRAFT_CANCEL_DENIED');
    await expect(client.cancel(input.requestIds.operator, 5)).rejects.toThrow('QUALIFICATION_DRAFT_CANCEL_DENIED');
    expect(send).toHaveBeenCalledOnce();
  });
});
