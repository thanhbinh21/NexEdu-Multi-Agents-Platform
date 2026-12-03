import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ResearchCapabilityViewV1, ResearchViewV1 } from '@lms/types';
import { reconcileResearchAdmissionByRequestId } from '../use-deep-research';
import { ResearchForm } from './research-form';
import type { ResearchRetryDraft } from './research-labels';

const CAPABILITIES: ResearchCapabilityViewV1 = {
  primary: {
    available: true,
    profileVersion: 'research-profile-v1',
    termsVersion: 'research-terms-v1',
    disclosure: 'Nội dung được xử lý theo chính sách nghiên cứu của NexEdu.',
  },
  backup: { available: false, profileVersion: null, termsVersion: null, disclosure: null },
  limits: { maxGoalLength: 2_000, maxSeeds: 5, maxCustomFields: 8, hardDeadlineMs: 180_000 },
  approvedPublishers: [],
};

const RETRY_DRAFT: ResearchRetryDraft = {
  key: 1,
  researchMode: 'APP_BLUEPRINT',
  goal: 'So sánh PostgreSQL và MySQL',
  additionalContext: 'Đội ngũ hai người',
  appType: 'Ứng dụng web',
  teamSize: '2 người',
  skillLevel: '',
  timeline: '',
  budget: '',
  scaleOrCompliance: '',
  versionConstraint: 'PostgreSQL 17',
  customFields: [{ label: 'Triển khai', value: 'Docker' }],
  seeds: ['https://www.postgresql.org/docs/17/'],
  language: 'vi',
};

function renderForm(prefillDraft: ResearchRetryDraft | null = null) {
  return renderToStaticMarkup(<ResearchForm
    capabilities={CAPABILITIES}
    capabilitiesLoading={false}
    capabilitiesError={null}
    onReloadCapabilities={vi.fn()}
    submitting={false}
    disabledByActiveTask={false}
    prefillDraft={prefillDraft}
    onStart={async () => true}
  />);
}

describe('ResearchForm composer', () => {
  it('keeps the natural prompt central and groups start, source, and options controls together', () => {
    const html = renderForm();

    expect(html).toMatch(/<form[^>]*class="[^"]*mx-auto[^"]*max-w-3xl/);
    expect(html).toContain('rows="1"');
    expect(html).toContain('Bạn muốn nghiên cứu điều gì?');
    expect(html).toContain('Thêm nguồn');
    expect(html).toContain('Tùy chọn');
    expect(html).toContain('Bắt đầu nghiên cứu');
    expect(html).toContain('aria-expanded="false" aria-controls="research-options"');
    expect(html).toContain('id="research-options" hidden=""');
    expect(html).toContain('Cho phép gửi yêu cầu và nội dung công khai đến đối tác AI.');
    expect(html).toContain(CAPABILITIES.primary.disclosure);
  });

  it('keeps retry URLs and structured constraints visible and removable in the composer', () => {
    const html = renderForm(RETRY_DRAFT);

    expect(html).toContain('aria-expanded="true" aria-controls="research-options"');
    expect(html).toContain('https://www.postgresql.org/docs/17/');
    expect(html).toContain('aria-label="Xóa nguồn tham khảo 1"');
    expect(html).toContain('Ràng buộc đã giữ: Ứng dụng web · 2 người');
    expect(html).toContain('value="Docker"');
    expect(html).toContain('value="PostgreSQL 17"');
  });

  it('reconciles a malformed 2xx admission response by exact requestId without creating a duplicate', async () => {
    const requestId = '44444444-4444-4444-8444-444444444444';
    const recoveredTask: ResearchViewV1 = {
      id: '55555555-5555-4555-8555-555555555555',
      requestId,
      conversationId: null,
      status: 'QUEUED',
      phase: 'QUEUED',
      revision: 1,
      workflowEpoch: 1,
      handoffStatus: 'NONE',
      handoffRevision: 0,
      goal: 'So sánh PostgreSQL 16 và 17',
      language: 'vi',
      canCancel: true,
      stale: false,
      limitations: [],
      result: null,
      handoff: null,
      acceptedAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
      deadlineAt: '2026-12-03T10:04:00.000Z',
    };
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { items: [recoveredTask], nextCursor: null } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const found = await reconcileResearchAdmissionByRequestId({
      listUrl: '/api/learning-research/tasks',
      requestId,
      actorId: 'user-1',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(found?.id).toBe(recoveredTask.id);
    expect(found?.requestId).toBe(requestId);
  });
});
