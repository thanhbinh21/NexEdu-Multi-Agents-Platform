import { expect, it, vi } from 'vitest';

const { writeFile } = vi.hoisted(() => ({ writeFile: vi.fn() }));
vi.mock('node:fs/promises', () => ({ writeFile, readFile: vi.fn() }));
vi.mock('../../scripts/lib/development-targets.mjs', () => ({
  resolveAndVerifyDevelopmentTargets: async (services: string[]) =>
    services.map(service => ({ service, connectionString: 'mock-only' })),
}));
vi.mock('pg', () => ({
  Client: class {
    async connect() {}
    async end() {}
    async query(sql: string) {
      const tables = ['course_versions', 'goal_learning_pack_versions', 'learning_units',
        'enrollments', 'lesson_progress', 'assessment_attempts', 'attempt_answers',
        'grading_decisions', 'foundation_practice_attempts', 'knowledge_state_projections',
        'goal_plans', 'mastery_evidence', 'orders', 'order_events',
        'payment_provider_transactions', 'refunds'];
      return { rowCount: 0, rows: sql.includes('information_schema')
        ? tables.map(table_name => ({ table_name })) : [] };
    }
  },
}));

it('captures history with exclusive creation so existing acceptance cannot be overwritten', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await import('../../scripts/knowledge-foundation/history-fingerprint.mjs');
    expect(writeFile).toHaveBeenCalledWith(
      'docs/evidence/knowledge-first/history-fingerprint.json', expect.any(String), { flag: 'wx' },
    );
  } finally { log.mockRestore(); }
});
