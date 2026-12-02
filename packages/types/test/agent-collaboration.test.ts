import { describe, expect, it } from 'vitest';
import * as contracts from '../src/index.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';
const UUID_4 = '44444444-4444-4444-8444-444444444444';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const ISO_NOW = '2026-12-01T10:00:00.000Z';
const ISO_EXP = '2026-12-08T10:00:00.000Z';

describe('WP1 Multi-Agent V1 shared contracts', () => {
  it('validates DelegationDecisionV1 and rejects unknown capability, version, or authority fields', () => {
    const valid = {
      kind: 'DELEGATE_RESEARCH' as const,
      capability: 'research.advisor' as const,
      capabilityVersion: 1 as const,
      goal: 'Nghiên cứu kiến trúc backend phù hợp để xây nền tảng học TOEIC và so sánh các lựa chọn.',
      deliverable: 'TECH_RESEARCH_REPORT' as const,
      language: 'vi' as const,
      focusQuestions: ['So sánh NestJS và Go cho hệ thống luyện thi TOEIC?'],
      contextRefIds: ['ctx-ref-1'],
    };

    const parsedDecision = contracts.delegationDecisionV1Schema.parse(valid);
    expect(parsedDecision.kind).toBe('DELEGATE_RESEARCH');
    expect(contracts.companionActionDecisionV2Schema.parse(valid).kind).toBe('DELEGATE_RESEARCH');
    expect(contracts.normalizeActionDecision(valid).kind).toBe('DELEGATE_RESEARCH');

    // Reject unknown capability, version, extra fields, and model-supplied authority fields
    const invalidPayloads: Record<string, unknown>[] = [
      { ...valid, capability: 'other.agent' },
      { ...valid, capabilityVersion: 2 },
      { ...valid, deliverable: 'ROADMAP_APPLY' },
      { ...valid, actorId: 'user-1' },
      { ...valid, ownerId: 'user-1' },
      { ...valid, consent: { accepted: true } },
      { ...valid, deadlineAt: ISO_EXP },
      { ...valid, extraField: 'nope' },
      { ...valid, focusQuestions: Array.from({ length: 9 }, (_, i) => `Question ${i}`) },
      { ...valid, focusQuestions: ['x'.repeat(501)] },
      { ...valid, contextRefIds: Array.from({ length: 13 }, (_, i) => `ref-${i}`) },
    ];
    for (const payload of invalidPayloads) {
      expect(contracts.delegationDecisionV1Schema.safeParse(payload).success).toBe(false);
    }
  });

  it('preserves legacy companion action decisions alongside DELEGATE_RESEARCH', () => {
    expect(contracts.companionActionDecisionSchema.parse({ kind: 'CHAT' }).kind).toBe('CHAT');
    expect(contracts.companionActionDecisionSchema.parse({
      kind: 'PREPARE_ROADMAP',
      goal: 'Learn PostgreSQL',
      destination: { kind: 'CREATE' },
    }).kind).toBe('PREPARE_ROADMAP');
  });

  it('validates ResearchContextPacketV1 bounds (<=12 refs, <=32 KiB UTF-8, <=6000 tokens)', () => {
    const validPacket = {
      version: 1 as const,
      packetHash: HASH_A,
      goal: 'So sánh NestJS và Fastify cho nền tảng học TOEIC',
      deliverable: 'TECH_RESEARCH_REPORT' as const,
      language: 'vi' as const,
      focusQuestions: ['Độ ổn định ecosystem TypeScript?'],
      constraints: [
        { text: 'Team 3 người', basis: 'USER_PROVIDED' as const },
        { text: 'Ưu tiên triển khai container đơn giản', basis: 'ADVISOR_ASSUMPTION' as const },
      ],
      selectedContext: [
        {
          id: 'ctx-1',
          type: 'PUBLIC_ROADMAP' as const,
          title: 'Backend Developer',
          revisionOrFingerprint: HASH_B,
          fetchedAt: ISO_NOW,
          rightsRef: 'nexedu-public-v1',
          exportClass: 'PUBLIC_CATALOG' as const,
          sourceLocator: '/roadmaps/backend',
          excerpt: 'Lộ trình Backend bao gồm API, PostgreSQL và caching.',
        },
      ],
      omissions: [{ category: 'HISTORY', reason: 'Excluded full conversation transcript' }],
      exportBinding: {
        purpose: 'research-text' as const,
        profileVersion: 'deepseek-v4-flash-v1',
        termsVersion: 'research-terms-v1',
        sourcePolicyVersion: 'publisher-v1',
        allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'] as const,
        consentHash: HASH_B,
      },
      estimatedTokens: 320,
    };

    expect(contracts.researchContextPacketV1Schema.parse(validPacket).packetHash).toBe(HASH_A);
    expect(contracts.researchContextPacketV1Schema.safeParse({ ...validPacket, estimatedTokens: 6_001 }).success).toBe(false);
    expect(contracts.researchContextPacketV1Schema.safeParse({
      ...validPacket,
      selectedContext: Array.from({ length: 13 }, (_, i) => ({ ...validPacket.selectedContext[0]!, id: `ctx-${i}` })),
    }).success).toBe(false);

    // Oversized > 32 KiB serialized packet rejected
    const hugePacket = {
      ...validPacket,
      selectedContext: Array.from({ length: 12 }, (_, i) => ({
        ...validPacket.selectedContext[0]!,
        id: `ctx-${i}`,
        excerpt: 'a'.repeat(3_500),
      })),
    };
    expect(contracts.researchContextPacketV1Schema.safeParse(hugePacket).success).toBe(false);
  });

  it('validates Accept/Decline/View/Summary contracts and rejects unknown fields', () => {
    const acceptBody = {
      version: 1 as const,
      requestId: UUID_1,
      expectedRevision: 1,
      proposalHash: HASH_A,
      consent: {
        accepted: true as const,
        purpose: 'research-text' as const,
        profileVersion: 'deepseek-v4-flash-v1',
        termsVersion: 'research-terms-v1',
        packetHash: HASH_B,
      },
    };
    expect(contracts.acceptResearchDelegationV1Schema.parse(acceptBody).consent.purpose).toBe('research-text');
    expect(contracts.acceptResearchDelegationV1Schema.safeParse({ ...acceptBody, ownerId: 'forged' }).success).toBe(false);
    expect(contracts.acceptResearchDelegationV1Schema.safeParse({
      ...acceptBody,
      consent: { ...acceptBody.consent, accepted: false },
    }).success).toBe(false);

    const declineBody = {
      requestId: UUID_2,
      expectedRevision: 1,
      proposalHash: HASH_A,
    };
    expect(contracts.declineResearchDelegationV1Schema.parse(declineBody).expectedRevision).toBe(1);

    const summary = {
      id: UUID_3,
      conversationId: UUID_1,
      originTurnId: UUID_2,
      displayTitle: 'Nghiên cứu kiến trúc backend TOEIC',
      delegationId: UUID_4,
      revision: 2,
      workflowEpoch: 1,
      status: 'COMPLETED' as const,
      executionState: 'TERMINAL' as const,
      displayState: 'COMPLETED' as const,
      deliveryState: 'JOINED' as const,
      payloadExpiresAt: ISO_EXP,
      reportAvailable: true,
      acceptedAt: ISO_NOW,
      updatedAt: ISO_NOW,
      canCancel: false,
      safeMessageCode: 'RESEARCH_COMPLETED',
    };
    expect(contracts.researchTaskSummaryV1Schema.parse(summary).reportAvailable).toBe(true);
    expect(contracts.researchTaskSummaryV1Schema.safeParse({ ...summary, displayTitle: 'x'.repeat(161) }).success).toBe(false);
  });

  it('validates text-first ResearchArtifactRefV1 and ResearchKnowledgePacketV1 with empty findings and no reportDocument', () => {
    const textArtifactRef = {
      version: 1 as const,
      taskId: UUID_1,
      workflowEpoch: 1,
      resultHash: HASH_A,
      resultSchema: 'ResearchResultV1' as const,
      createdAt: ISO_NOW,
      payloadExpiresAt: ISO_EXP,
      representation: {
        kind: 'TEXT_REPORT' as const,
        contentVersion: 1 as const,
        reportTextHash: HASH_B,
      },
    };
    expect(contracts.researchArtifactRefV1Schema.parse(textArtifactRef).representation.kind).toBe('TEXT_REPORT');

    const packet = {
      version: 1 as const,
      purpose: 'UC1_COMPLETION' as const,
      artifact: textArtifactRef,
      content: {
        kind: 'TEXT_REPORT' as const,
        summaryText: 'NestJS và PostgreSQL phù hợp cho hệ thống học TOEIC với nhóm nhỏ [1].',
        excerpts: [
          {
            excerptId: 'ex-1',
            startUtf16: 0,
            endUtf16: 65,
            text: 'NestJS cung cấp kiến trúc modular TypeScript phù hợp LMS hiện đại [1].',
            citationNumbers: [1],
          },
        ],
        omittedContent: false,
      },
      sources: [
        {
          number: 1,
          source: {
            evidenceId: 'ev-1',
            publisherKey: 'nestjs-docs',
            title: 'NestJS Documentation',
            url: 'https://docs.nestjs.com/',
            retrievedAt: ISO_NOW,
            rightsRef: 'mit-docs',
          },
          contentHash: HASH_A,
          rightsExpiry: null,
          stale: false,
        },
      ],
      provenanceMode: 'EVIDENCE_BACKED' as const,
      limitations: [],
      asOf: ISO_NOW,
    };

    const parsedPacket = contracts.researchKnowledgePacketV1Schema.parse(packet);
    expect(parsedPacket.content.kind).toBe('TEXT_REPORT');
    expect(parsedPacket.purpose).toBe('UC1_COMPLETION');

    // Reject invalid offset (end <= start)
    expect(contracts.researchKnowledgePacketV1Schema.safeParse({
      ...packet,
      content: {
        ...packet.content,
        excerpts: [{ ...packet.content.excerpts[0]!, startUtf16: 10, endUtf16: 10 }],
      },
    }).success).toBe(false);

    // Reject excerpt citation referencing missing source number
    expect(contracts.researchKnowledgePacketV1Schema.safeParse({
      ...packet,
      content: {
        ...packet.content,
        excerpts: [{ ...packet.content.excerpts[0]!, citationNumbers: [2] }],
      },
    }).success).toBe(false);

    // Reject UC3 inference purpose
    expect(contracts.researchKnowledgePacketV1Schema.safeParse({
      ...packet,
      purpose: 'UC3_INFERENCE_CONTEXT',
    }).success).toBe(false);

    // Reject non-ascending or duplicate source numbers
    expect(contracts.researchKnowledgePacketV1Schema.safeParse({
      ...packet,
      sources: [packet.sources[0]!, { ...packet.sources[0]! }],
    }).success).toBe(false);

    // Validates CompanionTurnView with RESEARCH_RESULT presentation and omitted inputText
    const completionTurn = {
      turnId: UUID_2,
      sequence: 2,
      status: 'COMPLETED' as const,
      revision: 1,
      createdAt: ISO_NOW,
      result: {
        blocks: [{ text: 'Báo cáo nghiên cứu đã sẵn sàng.', evidence: 'GENERAL' as const, citationRefs: [] }],
        supportingSources: [],
        relatedResources: [],
        groundingStatus: 'GENERAL' as const,
      },
      presentation: {
        kind: 'RESEARCH_RESULT' as const,
        originTurnId: UUID_3,
        delegationId: UUID_4,
        artifact: textArtifactRef,
        knowledgePacket: packet,
        status: 'COMPLETED' as const,
      },
    };
    const parsedTurn = contracts.companionTurnViewSchema.parse(completionTurn);
    expect(parsedTurn.inputText).toBeUndefined();
    expect(parsedTurn.presentation?.kind).toBe('RESEARCH_RESULT');

    // Blank inputText must still be rejected
    expect(contracts.companionTurnViewSchema.safeParse({ ...completionTurn, inputText: '' }).success).toBe(false);
    expect(contracts.companionTurnViewSchema.safeParse({ ...completionTurn, inputText: '   ' }).success).toBe(false);

    // Origin CHAT turn with researchDelegationRef
    const originTurn = {
      turnId: UUID_3,
      sequence: 1,
      status: 'COMPLETED' as const,
      revision: 1,
      createdAt: ISO_NOW,
      inputText: 'Nghiên cứu kiến trúc backend cho nền tảng TOEIC',
      researchDelegationRef: { delegationId: UUID_4 },
    };
    expect(contracts.companionTurnViewSchema.parse(originTurn).researchDelegationRef?.delegationId).toBe(UUID_4);
  });

  it('validates ResearchCapacityPolicyV1 invariants', () => {
    const validPolicy = {
      revision: 1,
      researchSlots: 2,
      interactiveReservedSlots: 2,
      maxOutstandingResearch: 20,
      maxOutstandingResearchPerActor: 8,
      researchExecutionsPerActor: 1,
      leaseMs: 30_000,
    };
    expect(contracts.researchCapacityPolicyV1Schema.parse(validPolicy).researchSlots).toBe(2);
    expect(contracts.researchCapacityPolicyV1Schema.safeParse({ ...validPolicy, researchSlots: 0 }).success).toBe(false);
    expect(contracts.researchCapacityPolicyV1Schema.safeParse({
      ...validPolicy,
      maxOutstandingResearchPerActor: 25,
    }).success).toBe(false);
    expect(contracts.researchCapacityPolicyV1Schema.safeParse({
      ...validPolicy,
      researchExecutionsPerActor: 3,
    }).success).toBe(false);
  });
});
