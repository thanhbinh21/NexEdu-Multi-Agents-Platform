import { describe, expect, it, beforeAll } from 'vitest';
import pg from 'pg';
import { personalFingerprint } from '../../services/learning-service/src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../../scripts/lib/development-targets.mjs';
import { validatePersonalRoadmapDocument, type PersonalRoadmapView } from '../../packages/types/src/personal-roadmap.js';
import type { OperatorCapabilities } from '../../packages/types/src/learning-operator.js';
import type { RoadmapCatalogSnapshot } from '../../packages/types/src/roadmap.js';

const tokens: Record<string, string> = {};
let learningConnection: string | undefined;
let aiConnection: string | undefined;

async function kongRequest<T = unknown>(path: string, actor = 'student') {
  const response = await fetch(`http://localhost:8000${path}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(tokens[actor] ? { Authorization: `Bearer ${tokens[actor]}` } : {}),
    },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json() as { code: number; success: boolean; message: string; data: T; trace_id: string };
  return { status: response.status, body };
}

describe.runIf(process.env.AI_COMPOSED_ROADMAP_RUNTIME === 'true')(
  'AI Composed Roadmap runtime verification (Kong + PostgreSQL, evidence-preserving)',
  () => {
    let studentUserId = '';
    let catalog: RoadmapCatalogSnapshot;

    beforeAll(async () => {
      process.env.NODE_ENV = 'development';
      loadDevelopmentIdentityEnv();
      const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning', 'ai']);
      learningConnection = targets.find((t) => t.service === 'learning')!.connectionString;
      aiConnection = targets.find((t) => t.service === 'ai')!.connectionString;

      for (const identity of resolveDevelopmentIdentities()) {
        const response = await fetch('http://localhost:8000/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: identity.email, password: identity.password }),
          signal: AbortSignal.timeout(30_000),
        });
        expect(response.status).toBe(200);
        const payload = await response.json() as { data: { accessToken: string; user: { id: string } } };
        const roleKey = identity.role.toLowerCase();
        tokens[roleKey] ??= payload.data.accessToken;
        if (roleKey === 'student') studentUserId = payload.data.user.id;
      }

      const catalogRes = await kongRequest<RoadmapCatalogSnapshot>('/course/api/public/roadmaps', 'student');
      expect(catalogRes.status).toBe(200);
      expect(catalogRes.body.success).toBe(true);
      catalog = catalogRes.body.data;
    }, 60_000);

    it('exposes public catalog groups/items and enforces role boundaries on operator capabilities', async () => {
      expect(catalog.dataset.roadmaps.length).toBeGreaterThan(3);
      expect(catalog.dataset.items.length).toBeGreaterThan(10);

      const guestCap = await kongRequest('/learning/api/learning-operator/capabilities', 'guest');
      expect(guestCap.status).toBe(401);

      const studentCap = await kongRequest<OperatorCapabilities>('/learning/api/learning-operator/capabilities', 'student');
      expect(studentCap.status).toBe(200);
      expect(studentCap.body.success).toBe(true);
      expect(studentCap.body.data.enabled).toBe(true);
    });

    it('cross-verifies run-owned COMPOSED_ROADMAP create + EDIT_COMPOSED_STRUCTURE receipts without mutating or deleting history', async () => {
      const planId = process.env.AI_COMPOSED_PLAN_ID?.trim();
      const createTaskId = process.env.AI_COMPOSED_CREATE_TASK_ID?.trim();
      const editTaskId = process.env.AI_COMPOSED_EDIT_TASK_ID?.trim();
      const createCommandId = process.env.AI_COMPOSED_CREATE_COMMAND_ID?.trim();
      const editCommandId = process.env.AI_COMPOSED_EDIT_COMMAND_ID?.trim();

      if (!planId || !createTaskId || !editTaskId || !createCommandId || !editCommandId) {
        throw new Error('All AI_COMPOSED plan/task/command IDs are required to cross-verify §9 UI-applied composed roadmap runtime state.');
      }

      // 1. HTTP owner readback via Kong
      const ownPlanRes = await kongRequest<PersonalRoadmapView>(`/learning/api/my-roadmaps/${encodeURIComponent(planId)}`, 'student');
      expect(ownPlanRes.status).toBe(200);
      expect(ownPlanRes.body.success).toBe(true);
      const plan = ownPlanRes.body.data;
      expect(plan.id).toBe(planId);
      expect(plan.status).toBe('ACTIVE');
      expect(plan.sourceRoadmapId).toBeNull();
      expect(plan.revision).toBeGreaterThanOrEqual(editCommandId ? 2 : 1);
      expect(validatePersonalRoadmapDocument(plan.document).errors).toEqual([]);
      expect(plan.document.groups.length).toBeGreaterThanOrEqual(2);
      expect(plan.document.placements.length).toBeGreaterThanOrEqual(2);

      // Privacy boundary: non-owners receive 404
      for (const nonOwner of ['creator', 'admin']) {
        expect(tokens[nonOwner]).toBeTruthy();
        const res = await kongRequest(`/learning/api/my-roadmaps/${encodeURIComponent(planId)}`, nonOwner);
        expect(res.status).toBe(404);
      }

      // 2. Owner DB parity check (Learning DB): read-only verification of commands & row
      const learningClient = new pg.Client({ connectionString: learningConnection, connectionTimeoutMillis: 15_000 });
      await learningClient.connect();
      try {
        const planRow = await learningClient.query<{
          id: string; owner_id: string; revision: number; status: string; source_roadmap_id: string | null;
        }>(
          'SELECT id, owner_id, revision, status, source_roadmap_id FROM personal_roadmaps WHERE id = $1',
          [planId],
        );
        expect(planRow.rows.length).toBe(1);
        expect(planRow.rows[0]!.owner_id).toBe(studentUserId);
        expect(planRow.rows[0]!.revision).toBe(plan.revision);
        expect(planRow.rows[0]!.source_roadmap_id).toBeNull();

        const cmdRows = await learningClient.query<{ command_id: string; operation: string; payload_hash: string }>(
          'SELECT command_id, operation, payload_hash FROM personal_roadmap_commands WHERE plan_id = $1 ORDER BY created_at ASC',
          [planId],
        );
        expect(cmdRows.rows.length).toBeGreaterThanOrEqual(editCommandId ? 2 : 1);
        if (createCommandId) {
          expect(cmdRows.rows.some((r) => r.command_id === createCommandId)).toBe(true);
        }
        if (editCommandId) {
          expect(cmdRows.rows.some((r) => r.command_id === editCommandId)).toBe(true);
        }
        for (const [taskId, commandId, kind] of [
          [createTaskId, createCommandId, 'COMPOSED_ROADMAP'],
          [editTaskId, editCommandId, 'EDIT_COMPOSED_STRUCTURE'],
        ]) {
          const receipts = await learningClient.query(
            'SELECT * FROM agent_owner_commands WHERE owner_id = $1 AND task_id = $2 AND command_id = $3',
            [studentUserId, taskId, commandId],
          );
          expect(receipts.rows).toHaveLength(1);
          const receipt = receipts.rows[0]!;
          expect(receipt.kind).toBe(kind);
          expect(receipt.state).toBe('COMMITTED');
          expect(receipt.native_receipt_ref).toBe(commandId);
          expect(receipt.confirmation_request_id).toBeTruthy();
          expect(receipt.commit_proof).toMatchObject({ ownerId: studentUserId, taskId,
            commandId, operationId: receipt.operation_id, planId, recipeHash: receipt.recipe_hash,
            effectiveHash: receipt.effective_hash });
          const native = cmdRows.rows.find(row => row.command_id === commandId)!;
          expect(native).toBeDefined();
          expect(native.operation).toBe(kind === 'COMPOSED_ROADMAP' ? 'CREATE' : 'SAVE');
          expect(receipt.commit_proof.payloadHash).toBe(native.payload_hash);
          expect(['COMPLETE', 'APPLIED_THEN_CHANGED']).toContain(receipt.readback?.kind);
          if (kind === 'EDIT_COMPOSED_STRUCTURE') {
            expect(receipt.readback.kind).toBe('COMPLETE');
            expect(receipt.commit_proof.documentHash).toBe(personalFingerprint(plan.document));
            expect(receipt.commit_proof.planRevision).toBe(plan.revision);
          }
        }
      } finally {
        await learningClient.end();
      }

      // 3. AI DB parity check (AI DB): verify operator task linkage without deleting/altering rows
      if (aiConnection && (createTaskId || editTaskId)) {
        const aiClient = new pg.Client({ connectionString: aiConnection, connectionTimeoutMillis: 15_000 });
        await aiClient.connect();
        try {
          for (const taskId of [createTaskId, editTaskId].filter((v): v is string => Boolean(v))) {
            const taskRows = await aiClient.query<{ id: string; ownerId: string; status: string; kind: string }>(
              'SELECT id, "ownerId", status, kind FROM learning_operator_tasks WHERE id = $1',
              [taskId],
            );
            expect(taskRows.rows.length).toBe(1);
            expect(taskRows.rows[0]!.ownerId).toBe(studentUserId);
            expect(taskRows.rows[0]!.status).toBe('COMPLETED');
          }
        } finally {
          await aiClient.end();
        }
      }
    }, 30_000);
  },
);
