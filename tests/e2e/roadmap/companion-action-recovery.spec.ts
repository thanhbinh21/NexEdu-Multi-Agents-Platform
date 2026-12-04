import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type Route } from '@playwright/test';
import type { AgentWorkspaceDraftView, CompanionConversationView, CompanionTurnView } from '@lms/types';
import { COMPANION_BOUNDS } from '../../../packages/types/src/learning-companion';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
const response = (route: Route, code: number, data: unknown) => route.fulfill({
  status: code,
  contentType: 'application/json',
  body: JSON.stringify({ success: code < 400, code, message: '', data, trace_id: '' }),
});

async function login(page: Page) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/ai')}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/ai', { waitUntil: 'domcontentloaded', timeout: 60_000 });
}

test('lost roadmap-action ACK recovery keeps a newer draft after accepted turn readback', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD,
    'Requires the configured Development learner identity.');
  test.setTimeout(120_000);
  await login(page);

  const conversationId = randomUUID();
  const otherConversationId = randomUUID();
  const requestId = randomUUID();
  const switchedRequestId = randomUUID();
  const turnId = randomUUID();
  const taskId = randomUUID();
  const originalText = 'Tạo lộ trình SQL ban đầu';
  const editedText = 'Bản nháp mới cần giữ lại';
  const command = {
    requestId,
    expectedRevision: 3,
    goal: originalText,
    operatorConsent: { termsVersion: 'test-terms', profileVersion: 'test-profile', accepted: true as const },
  };
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  let draft: AgentWorkspaceDraftView = {
    id: randomUUID(),
    mode: 'COMPANION',
    revision: 1,
    content: null,
    expiresAt,
  };
  const conversations = new Map<string, CompanionConversationView>([conversationId, otherConversationId].map(id => [id, {
    conversationId: id,
    engineVersion: 'UNIFIED_V1',
    revision: 1,
    status: 'ACTIVE',
    turns: [],
    nextCursor: null,
  }]));
  const lookupCounts = new Map<string, number>();
  let turnReadCount = 0;
  let allowActionRefRead = false;
  let releaseSwitchedLookup!: () => void;
  let signalSwitchedLookup!: () => void;
  const switchedLookupGate = new Promise<void>(resolve => { releaseSwitchedLookup = resolve; });
  const switchedLookupStarted = new Promise<void>(resolve => { signalSwitchedLookup = resolve; });
  const lookupIds: string[] = [];
  const blockedEffects: string[] = [];

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const method = request.method();

    if (pathname === '/api/agent-workspace/drafts/companion') {
      if (method === 'GET') return response(route, 200, draft);
      if (method === 'POST') {
        const body = request.postDataJSON() as { content: AgentWorkspaceDraftView['content'] };
        draft = { ...draft, revision: draft.revision + 1, content: body.content };
        return response(route, 200, draft);
      }
      if (method === 'DELETE') {
        draft = { ...draft, revision: draft.revision + 1, content: null };
        return response(route, 200, draft);
      }
    }

    if (pathname === '/api/learning-companion/capabilities') {
      return response(route, 200, {
        enabled: true,
        unifiedEnabled: true,
        unifiedConsentProfile: { termsVersion: 'test-terms', profileVersion: 'test-profile', disclosure: 'Kiểm thử phục hồi.' },
        mode: 'READ_ONLY',
        reason: 'READY',
        termsVersion: 'test-terms',
        profileVersion: 'test-profile',
        features: { history: true, actions: true, context: true, practice: false, images: false, memory: false },
        bounds: COMPANION_BOUNDS,
      });
    }

    if (pathname === '/api/learning-companion/conversations' && method === 'GET') {
      const items = [
        { id: conversationId, title: 'Recovery test', createdAt: expiresAt, lastActivity: expiresAt,
          status: 'ACTIVE', turnCount: conversations.get(conversationId)!.turns.length },
        { id: otherConversationId, title: 'Other recovery conversation', createdAt: expiresAt, lastActivity: expiresAt,
          status: 'ACTIVE', turnCount: conversations.get(otherConversationId)!.turns.length },
      ];
      return response(route, 200, { items, nextCursor: null });
    }

    if (pathname === '/api/learning-companion/history' && method === 'GET') {
      return response(route, 200, { schemaVersion: 1, items: [conversationId, otherConversationId].map(id => ({
        schemaVersion: 1, id, conversationId: id, revision: 1, createdAt: expiresAt, kind: 'CONVERSATION', status: 'ACTIVE',
      })), nextCursor: null });
    }

    const activeConversationId = [conversationId, otherConversationId].find(id =>
      pathname.startsWith(`/api/learning-companion/conversations/${id}`));
    const base = activeConversationId ? `/api/learning-companion/conversations/${activeConversationId}` : '';
    if (activeConversationId && pathname === base && method === 'GET') {
      return response(route, 200, conversations.get(activeConversationId));
    }

    if (activeConversationId && pathname === `${base}/turns` && method === 'GET' && searchParams.has('requestId')) {
      const lookupRequestId = searchParams.get('requestId') ?? '';
      const lookupCount = (lookupCounts.get(lookupRequestId) ?? 0) + 1;
      lookupCounts.set(lookupRequestId, lookupCount);
      lookupIds.push(lookupRequestId);
      if (lookupRequestId === switchedRequestId) {
        if (lookupCount === 4) {
          signalSwitchedLookup();
          await switchedLookupGate;
        }
        return response(route, 404, null);
      }
      if (lookupCount === 1) return response(route, 404, null);
      return response(route, 200, { conversationId: activeConversationId, turnId, revision: 4 });
    }

    if (activeConversationId && pathname === `${base}/turns/${turnId}` && method === 'GET') {
      turnReadCount += 1;
      if (!allowActionRefRead) return response(route, 503, null);
      const turn: CompanionTurnView = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: expiresAt,
        inputText: originalText, actionRef: { kind: 'ROADMAP', taskId } };
      conversations.set(conversationId, { ...conversations.get(conversationId)!, revision: 2, turns: [turn] });
      return response(route, 200, turn);
    }

    if (method === 'POST' && (
      activeConversationId && pathname === `${base}/actions/roadmap`
      || pathname.startsWith('/api/learning-operator/')
      || pathname.startsWith('/api/my-roadmaps/')
      || activeConversationId && pathname === `${base}/turns`
    )) {
      blockedEffects.push(`${method} ${pathname}`);
      return route.abort();
    }
    return route.continue();
  });

  await page.goto(`${origin}/ai?conversation=${conversationId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#workspace-composer')).toBeVisible({ timeout: 30_000 });
  draft = { ...draft, revision: draft.revision + 1, content: {
    mode: 'COMPANION',
    text: originalText,
    conversationId,
    pendingSubmit: { kind: 'ROADMAP_ACTION', requestId, command },
  } };
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#workspace-composer')).toHaveValue(originalText, { timeout: 30_000 });
  await expect(page.getByRole('alert').filter({ hasText: 'trạng thái chưa tải được' })).toBeVisible({ timeout: 30_000 });

  await page.locator('#workspace-composer').fill(editedText);
  await expect.poll(() => draft.content?.text).toBe(editedText);
  await expect.poll(() => turnReadCount).toBeGreaterThan(1);
  await page.waitForTimeout(1_000);

  expect(draft.content?.pendingSubmit).toEqual({ kind: 'ROADMAP_ACTION', requestId, command });
  allowActionRefRead = true;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.locator('#workspace-composer')).toHaveValue(editedText, { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeVisible({ timeout: 10_000 });

  expect(lookupIds.length).toBeGreaterThanOrEqual(3);
  expect(new Set(lookupIds)).toEqual(new Set([requestId]));
  expect(turnReadCount).toBeGreaterThanOrEqual(3);
  expect(draft.content).toMatchObject({ mode: 'COMPANION', text: editedText, conversationId });
  expect(draft.content).not.toHaveProperty('pendingSubmit');
  expect(blockedEffects).toEqual([]);

  draft = { ...draft, revision: draft.revision + 1, content: {
    mode: 'COMPANION', text: originalText, conversationId,
    pendingSubmit: { kind: 'ROADMAP_ACTION', requestId: switchedRequestId,
      command: { ...command, requestId: switchedRequestId } },
  } };
  await page.goto(`${origin}/ai?conversation=${conversationId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('alert').filter({ hasText: 'Chưa xác định được kết quả chuẩn bị lộ trình' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await switchedLookupStarted;
  await page.getByRole('link', { name: /Other recovery conversation/ }).click();
  await expect(page).toHaveURL(new RegExp(`conversation=${otherConversationId}`));
  releaseSwitchedLookup();
  await page.waitForTimeout(1_000);
  expect(blockedEffects).toEqual([]);
  expect(draft.content).toMatchObject({ mode: 'COMPANION', conversationId, text: originalText,
    pendingSubmit: { requestId: switchedRequestId } });
});
