#!/usr/bin/env node

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeAgentDevProfileHash, parseAgentDevProfile } from '../lib/agent-dev-profile.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);

function readFlag(name, fallback) {
  const eq = args.find((arg) => arg.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const mode = readFlag('--mode', 'INFERENCE_READY');
const hours = Number(readFlag('--hours', mode === 'CREATE_AUTHORIZED' ? '2' : '4'));
const maxCalls = Number(readFlag('--max-calls', '30'));
const maxCreate = Number(readFlag('--max-create', '2'));
const nativeOperationsArg = readFlag('--native-operations');
const nativeTaskIdsArg = readFlag('--native-task-ids');
const nativeTargetPlanIdsArg = readFlag('--native-target-plan-ids');
const maxNativeEffectsArg = readFlag('--max-native-effects');
const approvalRef = readFlag('--approval-ref', 'po-dev-grant');
const operationalRecord = readFlag('--operational-record');
const profilePath = path.resolve(root, readFlag('--out', operationalRecord ? '.agent-dev-profile.local.json' : '.agent-dev-evaluation.local.json'));

if (operationalRecord) {
  const record = JSON.parse(fs.readFileSync(path.resolve(root, operationalRecord), 'utf8'));
  if (!record.operational || record.expiresAt !== null || typeof record.approvalRef !== 'string' || !record.approvalRef.trim()) {
    throw new Error('An explicit PO operational record is required');
  }
  const signed = { ...record, approvalHash: computeAgentDevProfileHash(record) };
  parseAgentDevProfile(JSON.stringify(signed));
  fs.writeFileSync(profilePath, `${JSON.stringify(signed, null, 2)}\n`, { mode: 0o600 });
  console.log(`[dev:agent:profile] Loaded operational authorization ${signed.id}`);
  process.exit(0);
}

if (fs.existsSync(profilePath) && JSON.parse(fs.readFileSync(profilePath, 'utf8')).operational) {
  throw new Error('An evaluation grant cannot overwrite a Development operational profile');
}

if (!['SAFE_OFF', 'INFERENCE_READY', 'CREATE_AUTHORIZED'].includes(mode)) {
  console.error(`[dev:agent:profile] Invalid --mode "${mode}". Use SAFE_OFF, INFERENCE_READY, or CREATE_AUTHORIZED.`);
  process.exit(2);
}
if (!Number.isFinite(hours) || hours <= 0 || hours > (mode === 'CREATE_AUTHORIZED' ? 2 : 4)) {
  console.error(`[dev:agent:profile] --hours must be between 0.1 and ${mode === 'CREATE_AUTHORIZED' ? 2 : 4} for ${mode}.`);
  process.exit(2);
}
if (!Number.isInteger(maxCalls) || maxCalls < 1 || maxCalls > 180) {
  console.error('[dev:agent:profile] --max-calls must be an integer between 1 and 180.');
  process.exit(2);
}

const startsAtMs = Date.now();
const expiresAtMs = startsAtMs + Math.round(hours * 3600_000);
const maxGenerate = Math.max(1, Math.min(maxCalls, Math.floor(maxCalls / 2) || 1));
const maxCountTokens = Math.max(1, maxCalls - maxGenerate);
const nativeGrant = nativeOperationsArg !== undefined || nativeTaskIdsArg !== undefined
  || nativeTargetPlanIdsArg !== undefined || maxNativeEffectsArg !== undefined
  ? {
      ...(nativeOperationsArg !== undefined ? { nativeOperations: nativeOperationsArg.split(',').map(value => value.trim()) } : {}),
      ...(nativeTaskIdsArg !== undefined ? { nativeTaskIds: nativeTaskIdsArg.split(',').map(value => value.trim()) } : {}),
      ...(nativeTargetPlanIdsArg !== undefined ? { nativeTargetPlanIds: nativeTargetPlanIdsArg.split(',').map(value => value.trim()) } : {}),
      ...(maxNativeEffectsArg !== undefined ? { maxNativeEffects: Number(maxNativeEffectsArg) } : {}),
    }
  : {};

const unsigned = {
  version: 1,
  id: randomUUID(),
  mode,
  startsAt: new Date(startsAtMs).toISOString(),
  expiresAt: new Date(expiresAtMs).toISOString(),
  approvalRef,
  caps: {
    maxPhysicalCalls: maxCalls,
    maxCountTokens,
    maxGenerate,
    maxInputTokens: maxGenerate * 12_000,
    maxOutputTokens: maxGenerate * 3_000,
    maxUsdMicros: 50_000,
  },
  ...(mode === 'CREATE_AUTHORIZED' ? { nativeCreate: { maxEffects: maxCreate } } : {}),
  ...nativeGrant,
  openRouterFallbackAllowed: false,
};

const signed = {
  ...unsigned,
  approvalHash: computeAgentDevProfileHash(unsigned),
};

parseAgentDevProfile(JSON.stringify(signed), startsAtMs);
fs.writeFileSync(profilePath, `${JSON.stringify(signed, null, 2)}\n`, 'utf8');
console.log(`[dev:agent:profile] Wrote ${mode} profile to ${path.relative(root, profilePath)} (id=${signed.id}, expiresAt=${signed.expiresAt}, maxCalls=${maxCalls})`);
