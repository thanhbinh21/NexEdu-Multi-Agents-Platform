const { Client } = require('pg');
async function main() {
  const turnId = process.argv[2];
  if (!/^[0-9a-f-]{36}$/iu.test(turnId ?? '')) throw new Error('A turn ID is required.');
  const { resolveAndVerifyDevelopmentTargets } = await import('./lib/development-targets.mjs');
  const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['ai'], { includeGenericOverrides: false });
  const client = new Client({ connectionString });
  try {
    await client.connect();
    const turnResult = await client.query(
      'SELECT status,reason,"dispatchState","usageJournal" FROM learning_companion_turns WHERE id=$1', [turnId]);
    const turn = turnResult.rows[0];
    const journal = turn?.usageJournal && typeof turn.usageJournal === 'object' ? turn.usageJournal : {};
    const requests = Array.isArray(journal.requests) ? journal.requests : [];
    const requestIds = requests.flatMap((request) => typeof request?.requestId === 'string' ? [request.requestId] : []);
    const providerResult = requestIds.length ? await client.query([
      "SELECT r.request_id,r.capability,r.purpose,r.status AS request_status,r.provider,r.model,a.phase,",
      'a.dispatch_state,a.outcome,a.reserved_input_tokens,a.observed_input_tokens,a.reserved_output_tokens',
      ",r.result->'payload'->'functionCall'->>'name' AS function_name,",
      "r.result->'payload'->'functionCall'->'args'->'calls'->0->>'name' AS first_read_call,",
      "(SELECT array_agg(k) FROM jsonb_object_keys(r.result->'payload') AS k) AS payload_keys",
      'FROM ai_provider_requests r JOIN ai_provider_attempts a ON a.request_row_id=r.id',
      'WHERE r.request_id=ANY($1::text[]) ORDER BY a.created_at',
    ].join(' '), [requestIds]) : { rows: [] };
    process.stdout.write(JSON.stringify({
      turn: turn ? { status: turn.status, reason: turn.reason, dispatchState: turn.dispatchState,
        requests: requests.map(({ phase, dispatchCertainty, reservedUsdMicros, actualUsdMicros }) =>
          ({ phase, dispatchCertainty, reservedUsdMicros, actualUsdMicros })) } : null,
      provider: providerResult.rows,
    }));
  } finally { await client.end(); }
}
main().catch(() => {
  process.stderr.write('metadata query failed\n');
  process.exitCode = 1;
});
