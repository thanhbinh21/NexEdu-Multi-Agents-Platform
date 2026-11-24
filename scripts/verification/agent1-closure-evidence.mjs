#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const DISPATCH_STATES = new Set(['SENT', 'NOT_SENT', 'UNKNOWN']);
const PROVIDER_PHASES = new Set(['DECIDE', 'INITIAL_ADVANCED', 'REFINE', 'SYNTHESIZE']);

function validRequests(requests) {
  return Array.isArray(requests) && requests.length > 0
    && requests.every((request) => isRecord(request) && typeof request.requestId === 'string' && request.requestId.trim()
      && PROVIDER_PHASES.has(request.phase) && DISPATCH_STATES.has(request.dispatchCertainty));
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requestIdsFromJournal(journal) {
  if (journal === null || journal === undefined) return { requestIds: [], reason: 'MISSING_JOURNAL' };
  if (!isRecord(journal)) return { requestIds: [], reason: 'MALFORMED_JOURNAL' };

  const version = journal.version ?? 1;
  if (![1, 2, 3].includes(version) || typeof journal.requestId !== 'string' || !journal.requestId.trim()
    || !DISPATCH_STATES.has(journal.phase)) {
    return { requestIds: [], reason: 'MALFORMED_JOURNAL' };
  }

  const sources = [journal.requestId];
  if (version >= 2) {
    if (!validRequests(journal.requests)) {
      return { requestIds: [], reason: 'MALFORMED_JOURNAL' };
    }
    sources.push(...journal.requests.map((request) => request.requestId));
  }
  if (version === 3) {
    if (!validRequests(journal.backupRequests)) {
      return { requestIds: [], reason: 'MALFORMED_JOURNAL' };
    }
    sources.push(...journal.backupRequests.map((request) => request.requestId));
  }

  const requestIds = [...new Set(sources.map((id) => id.trim()))];
  return requestIds.length
    ? { requestIds, reason: null }
    : { requestIds: [], reason: 'MALFORMED_JOURNAL' };
}

function requestCertaintiesFromJournal(journal) {
  const certainties = new Map();
  if (!isRecord(journal)) return certainties;

  if (typeof journal.requestId === 'string' && DISPATCH_STATES.has(journal.phase)) {
    certainties.set(journal.requestId.trim(), journal.phase);
  }
  for (const requests of [journal.requests, journal.backupRequests]) {
    if (!Array.isArray(requests)) continue;
    for (const request of requests) {
      if (isRecord(request) && typeof request.requestId === 'string' && DISPATCH_STATES.has(request.dispatchCertainty)) {
        certainties.set(request.requestId.trim(), request.dispatchCertainty);
      }
    }
  }
  return certainties;
}

function readField(record, camelName, dbName) {
  return record[camelName] ?? record[dbName];
}

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function timestampMs(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function elapsedMs(start, end) {
  const startMs = timestampMs(start);
  const endMs = timestampMs(end);
  if (startMs === null || endMs === null || endMs < startMs) return null;
  return endMs - startMs;
}

function safeLabel(value, fallback) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,64}$/u.test(value) ? value : fallback;
}

function requestIdsForSample(sample) {
  if (sample.kind === 'COMPANION') return requestIdsFromJournal(sample.usageJournal);
  if (sample.kind !== 'OPERATOR') return { requestIds: [], reason: 'UNKNOWN_SAMPLE_KIND' };
  if (!Array.isArray(sample.requestIds)
    || sample.requestIds.some((id) => typeof id !== 'string' || !id.trim())) {
    return { requestIds: [], reason: 'MISSING_OPERATOR_REQUEST_IDS' };
  }
  const requestIds = [...new Set(sample.requestIds.map((id) => id.trim()))];
  return requestIds.length
    ? { requestIds, reason: null }
    : { requestIds: [], reason: 'MISSING_OPERATOR_REQUEST_IDS' };
}

function projectSample(sample, index) {
  if (!isRecord(sample)) throw new TypeError(`Sample ${index + 1} must be an object`);

  const idResult = requestIdsForSample(sample);
  const requestIdSet = new Set(idResult.requestIds);
  const certainties = requestCertaintiesFromJournal(sample.usageJournal);
  const matchingAttempts = Array.isArray(sample.attempts)
    ? sample.attempts.filter((attempt) => isRecord(attempt)
      && requestIdSet.has(readField(attempt, 'requestId', 'request_id')))
    : [];

  const providerAttempts = matchingAttempts.map((attempt) => {
    const requestId = readField(attempt, 'requestId', 'request_id');
    const createdAt = readField(attempt, 'createdAt', 'created_at');
    const settledAt = readField(attempt, 'settledAt', 'settled_at');
    const suppliedCertainty = attempt.dispatchCertainty ?? attempt.dispatchState ?? attempt.dispatch_state;
    const certainty = DISPATCH_STATES.has(suppliedCertainty)
      ? suppliedCertainty
      : certainties.get(requestId) ?? null;
    const phase = readField(attempt, 'phase', 'phase');
    const status = readField(attempt, 'status', 'status');
    return {
      phase: safeLabel(phase, 'UNAVAILABLE'),
      status: safeLabel(status, 'UNAVAILABLE'),
      dispatchCertainty: certainty,
      providerAttemptElapsedMs: elapsedMs(createdAt, settledAt),
      observedInputTokens: tokenCount(readField(attempt, 'observedInputTokens', 'observed_input_tokens')),
      observedOutputTokens: tokenCount(readField(attempt, 'observedOutputTokens', 'observed_output_tokens')),
    };
  });

  const allAttemptDurationsKnown = providerAttempts.length > 0
    && providerAttempts.every((attempt) => attempt.providerAttemptElapsedMs !== null);
  const providerAttemptElapsedMs = allAttemptDurationsKnown
    ? providerAttempts.reduce((total, attempt) => total + attempt.providerAttemptElapsedMs, 0)
    : null;
  const orderedAttempts = [...matchingAttempts].sort((left, right) => {
    const leftAt = timestampMs(readField(left, 'createdAt', 'created_at'));
    const rightAt = timestampMs(readField(right, 'createdAt', 'created_at'));
    return (leftAt ?? Number.POSITIVE_INFINITY) - (rightAt ?? Number.POSITIVE_INFINITY);
  });
  const firstAttemptAt = orderedAttempts.length ? readField(orderedAttempts[0], 'createdAt', 'created_at') : null;

  const output = {
    case: safeLabel(sample.case, `sample-${index + 1}`),
    lane: sample.kind === 'COMPANION' ? 'COMPANION_TURN' : sample.kind === 'OPERATOR' ? 'OPERATOR_TASK' : 'UNKNOWN',
    requestJournal: { requestCount: idResult.requestIds.length, reason: idResult.reason },
    bffAckMs: elapsedMs(sample.bffRequestStartedAt, sample.bffAcknowledgedAt),
    deliveredToFirstAttemptMs: elapsedMs(sample.lastDeliveredAt, firstAttemptAt),
    providerAttempts,
    providerAttemptElapsedMs,
    providerAttemptElapsedStatus: allAttemptDurationsKnown ? 'AVAILABLE'
      : providerAttempts.length ? 'TIMESTAMP_MISSING_OR_INVALID' : 'NO_MATCHING_ATTEMPTS',
    activeNonProviderMs: null,
    activeNonProviderStatus: 'NOT_VERIFIED_WITHOUT_SEGMENT_SPANS',
  };

  if (sample.kind === 'OPERATOR') {
    output.taskTotalMs = elapsedMs(sample.taskStartedAt, sample.taskTerminalAt);
  } else {
    output.submitToTerminalMs = elapsedMs(sample.submitStartedAt, sample.terminalAt);
  }

  return output;
}

function collectEvidence(input) {
  if (!isRecord(input) || !Array.isArray(input.samples)) {
    throw new TypeError('Input must contain a samples array');
  }
  return {
    schema: 'agent1-closure-evidence/v1',
    samples: input.samples.map(projectSample),
  };
}

function selfCheck() {
  for (const journal of [
    { version: 2, requestId: 'req-a', phase: 'SENT', requests: [] },
    { version: 3, requestId: 'req-a', phase: 'SENT', requests: [], backupRequests: [] },
    { requestId: 'req-a', phase: 'INVALID' },
    { requestId: 'req-a' },
    { version: 2, requestId: 'req-a', phase: 'SENT', requests: [{ requestId: 'req-a', phase: 'DECIDE', dispatchCertainty: 'INVALID' }] },
    { version: 3, requestId: 'req-a', phase: 'SENT', requests: [{ requestId: 'req-a', phase: 'DECIDE', dispatchCertainty: 'SENT' }], backupRequests: [] },
  ]) assert.deepEqual(requestIdsFromJournal(journal), { requestIds: [], reason: 'MALFORMED_JOURNAL' });
  assert.deepEqual(requestIdsFromJournal({ requestId: 'req-v1', phase: 'SENT' }), {
    requestIds: ['req-v1'], reason: null,
  });
  assert.deepEqual(requestIdsFromJournal({ version: 2, requestId: 'req-a', phase: 'SENT',
    requests: [{ requestId: 'req-a', phase: 'DECIDE', dispatchCertainty: 'SENT' }, { requestId: 'req-b', phase: 'REFINE', dispatchCertainty: 'SENT' }] }), {
    requestIds: ['req-a', 'req-b'], reason: null,
  });
  assert.deepEqual(requestIdsFromJournal({ version: 3, requestId: 'req-a', phase: 'UNKNOWN',
    requests: [{ requestId: 'req-a', phase: 'DECIDE', dispatchCertainty: 'SENT' }, { requestId: 'req-b', phase: 'REFINE', dispatchCertainty: 'SENT' }],
    backupRequests: [{ requestId: 'req-b', phase: 'DECIDE', dispatchCertainty: 'SENT' }, { requestId: 'req-c', phase: 'REFINE', dispatchCertainty: 'SENT' }] }), {
    requestIds: ['req-a', 'req-b', 'req-c'], reason: null,
  });
  assert.deepEqual(requestIdsFromJournal(undefined), { requestIds: [], reason: 'MISSING_JOURNAL' });
  assert.deepEqual(requestIdsFromJournal({ version: 3, requestId: 'req-a', requests: [], backupRequests: null }), {
    requestIds: [], reason: 'MALFORMED_JOURNAL',
  });

  const noAttempt = collectEvidence({ samples: [{ case: 'T1.1', kind: 'COMPANION',
    usageJournal: { requestId: 'req-v1', phase: 'SENT' }, attempts: [],
    prompt: 'must not be copied to evidence' }] });
  assert.equal(noAttempt.samples[0].providerAttemptElapsedMs, null);
  assert.equal(noAttempt.samples[0].providerAttemptElapsedStatus, 'NO_MATCHING_ATTEMPTS');
  assert.deepEqual(noAttempt.samples[0].providerAttempts, []);
  assert.equal(noAttempt.samples[0].activeNonProviderMs, null);
  assert.equal(noAttempt.samples[0].activeNonProviderStatus, 'NOT_VERIFIED_WITHOUT_SEGMENT_SPANS');
  assert.equal('toolCatalogMs' in noAttempt.samples[0], false);
  assert.equal(JSON.stringify(noAttempt).includes('must not be copied'), false);

  const knownAttempt = collectEvidence({ samples: [{ case: 'T2.1', kind: 'COMPANION',
    usageJournal: { version: 2, requestId: 'req-x', phase: 'SENT',
      requests: [{ requestId: 'req-x', phase: 'DECIDE', dispatchCertainty: 'UNKNOWN' }] },
    attempts: [{ requestId: 'req-x', phase: 'DECIDE', status: 'SUCCEEDED',
      createdAt: '2026-01-01T00:00:00.000Z', settledAt: '2026-01-01T00:00:02.500Z',
      observedInputTokens: 0, observedOutputTokens: null },
    { requestId: 'unrelated', phase: 'OTHER', createdAt: '2026-01-01T00:00:00.000Z',
      settledAt: '2026-01-01T00:00:10.000Z' }] }] });
  const projected = knownAttempt.samples[0];
  assert.equal(projected.providerAttemptElapsedMs, 2500);
  assert.equal(projected.providerAttempts.length, 1);
  assert.equal(projected.providerAttempts[0].dispatchCertainty, 'UNKNOWN');
  assert.equal(projected.providerAttempts[0].observedInputTokens, 0);
  assert.equal(projected.providerAttempts[0].observedOutputTokens, null);
  assert.equal(JSON.stringify(knownAttempt).includes('req-x'), false);

  const missingTimestamp = collectEvidence({ samples: [{ case: 'T3.1', kind: 'COMPANION',
    usageJournal: { requestId: 'req-y', phase: 'SENT' },
    attempts: [{ requestId: 'req-y', phase: 'DECIDE', dispatchState: 'UNKNOWN',
      createdAt: '2026-01-01T00:00:00.000Z', settledAt: null }] }] });
  assert.equal(missingTimestamp.samples[0].providerAttemptElapsedMs, null);
  assert.equal(missingTimestamp.samples[0].providerAttemptElapsedStatus, 'TIMESTAMP_MISSING_OR_INVALID');
  assert.equal(missingTimestamp.samples[0].providerAttempts[0].providerAttemptElapsedMs, null);
  assert.equal(missingTimestamp.samples[0].providerAttempts[0].dispatchCertainty, 'UNKNOWN');
  console.log('PASS agent1-closure-evidence self-check (V1/V2/V3 IDs, malformed journals, nullable timing/tokens, exact ID filter, safe projection)');
}

async function main(args) {
  if (args.length === 1 && args[0] === '--self-check') {
    selfCheck();
    return;
  }
  if (args.length === 2 && args[0] === '--input') {
    let input;
    try {
      input = JSON.parse(await readFile(args[1], 'utf8'));
    } catch {
      throw new Error('Unable to read valid evidence JSON input');
    }
    process.stdout.write(`${JSON.stringify(collectEvidence(input), null, 2)}\n`);
    return;
  }
  throw new Error('Usage: node scripts/verification/agent1-closure-evidence.mjs --self-check | --input <offline-evidence.json>');
}

main(process.argv.slice(2)).catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
