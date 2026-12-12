import { describe, expect, it } from 'vitest';
import { buildAiContextPacket } from '../../src/learning-companion/unified-context.js';
import { projectPacketPersonalization } from '../../src/learning-companion/study-coach.js';

const at = new Date('2026-12-11T10:00:00.000Z');

function packet(personalized: boolean) {
  return buildAiContextPacket({
    ownerId: 'learner-1', conversationId: '00000000-0000-4000-8000-000000000001',
    turnId: '00000000-0000-4000-8000-000000000002', runId: '00000000-0000-4000-8000-000000000003',
    purpose: 'MAIN', dataClass: 'OWNER_SCOPED_READ', goal: 'Review my weak areas',
    constraints: ['Mục tiêu học đã xác nhận của người học: Learn SQL', 'Tín hiệu ôn tập formative đã lưu: HTTP caching 1/2'],
    ...(personalized ? { personalization: { schemaVersion: 1 as const, intent: 'PERSONALIZED_REVIEW' as const,
      profileKeys: ['GOAL' as const], memoryRefs: [] } } : {}),
    passages: [], policyVersion: 'policy-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
    createdAt: at.toISOString(), expiresAt: new Date(+at + 60_000).toISOString(),
  });
}

describe('Study Coach selective personalization', () => {
  it('passes bounded profile and memory context only for an explicitly personalized, owner-scoped packet', () => {
    expect(packet(true)).toMatchObject({ dataClass: 'OWNER_SCOPED_READ', personalization: { intent: 'PERSONALIZED_REVIEW' } });
    expect(projectPacketPersonalization(packet(true))).toEqual([
      'Mục tiêu học đã xác nhận của người học: Learn SQL',
      'Tín hiệu ôn tập formative đã lưu: HTTP caching 1/2',
    ]);
    expect(projectPacketPersonalization(packet(false))).toEqual([]);
  });
});
