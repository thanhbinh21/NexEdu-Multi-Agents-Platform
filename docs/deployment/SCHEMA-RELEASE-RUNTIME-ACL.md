# Schema release runtime ACL recipe

The content-addressed schema release includes `runtime-role-grants.sql` and its SHA-256 in `MANIFEST.json`. Build/verify the current additive release with `pnpm schema:release:package` / `pnpm schema:release:verify`; the commands explicitly allowlist the Learning legacy-accounting removal and Creator Path certificate deduplication, Auth access grants, both AI governance migrations, and Payment payout reconciliation. Earlier Phase 1–3 artifacts remain immutable. Apply `runtime-role-grants.sql` after `prisma migrate deploy` for that owner database and before starting its runtime service. Reapply it after every forward migration; the final revoke keeps `_prisma_migrations` unreadable by runtime roles.

The already-applied Auth migration retains its exact ledger name `202611280001_ai_access_grants`. Packaging permits this one historical 12-digit name only when explicitly allowlisted; all other forward migration names still require 14 digits. Do not rename or rewrite an applied migration.

## Inputs and target checks

The recipe requires four `psql` variables: `owner`, `expected_database`, `runtime_role`, and `migration_role`. Both roles must already exist. The migration role must be the active role for the recipe, and the runtime role must be distinct, non-elevated, have no role memberships, and own no target database, schema, or application objects. The connected database must exactly match `expected_database`. The recipe quotes identifiers and validates these conditions before granting access.

Use a direct migration endpoint for Neon and a protected `.pgpass` file or an interactive password prompt. Keep passwords out of command arguments, environment dumps, release artifacts, and logs. For example:

```sh
PGSSLMODE=require psql --no-psqlrc --set ON_ERROR_STOP=1 \
  --host "$MIGRATION_DB_HOST" --username "$MIGRATION_DB_USER" --dbname "$EXPECTED_DATABASE" \
  --set owner=auth --set expected_database="$EXPECTED_DATABASE" \
  --set runtime_role=nexedu_auth_runtime --set migration_role=nexedu_auth_migrator \
  --file "$SCHEMA_RELEASE_DIR/runtime-role-grants.sql"
```

Set the four identifiers to the target owner's values. Do not point this Development recipe at the existing Development databases during cold-bootstrap rehearsals; use the rehearsal's unique database and role names.

## Permission policy

For Auth, Catalog, Learning, Payment, and Platform, the recipe grants `CONNECT`, schema `USAGE`, CRUD on existing public tables other than `_prisma_migrations`, and `USAGE`/`SELECT` on public sequences. It installs matching table and sequence defaults for objects later created by the migration role. It revokes direct grants first, then re-applies this allowlist, and fails if runtime can create in `public` or read the Prisma ledger.

For AI, the same parameterized recipe applies only the currently verified table allowlist and does not grant sequence access or future table/sequence defaults:

| Tables | Runtime privileges |
|---|---|
| `ai_account_consents`, `ai_agent_job_outbox`, `ai_provider_attempts`, `ai_provider_daily_usage`, `ai_provider_requests`, `ai_runtime_authorities`, `ai_workspace_drafts`, `learning_companion_conversations`, `learning_companion_turns`, `learning_operator_operations`, `learning_operator_tasks`, `learning_operator_usage_attempts`, `research_tasks` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `ai_background_job_replays`, `ai_job_quarantines`, `ai_transcription_requests` | `SELECT`, `INSERT`, `UPDATE` |
| `_prisma_migrations` | No runtime privileges |
| `ai_governance_config` | `SELECT`, `INSERT`, `UPDATE` |
| `ai_governance_revisions` | `SELECT`, `INSERT` (append-only audit) |

An AI forward migration that adds or changes runtime data access must include explicit reviewed grants and update this allowlist. Do not enable AI default table or sequence privileges.

The recipe is idempotent. Keep the manifest and recipe hash with the release evidence; a passing migration alone does not prove runtime grants or migration-ledger isolation.
