#!/usr/bin/env node
// Phase A is deliberately offline. No ENV loading, provider imports or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));

try {
  assert.deepEqual(process.argv.slice(2), ['--offline'], 'Only --offline is supported in Phase A');
  const config = readJson('scripts/fixtures/m5-provider-config.json');
  assert.equal(config.status, 'NOT_READY');
  assert.equal(config.billingAuthorized, false);
  assert.equal(config.credentialFile, '.env');
  assert.equal(config.preflightLimits.paidSpendCapUsd, 0);
  assert.equal(config.preflightLimits.automaticRetries, 0);
  assert.equal(config.preflightLimits.concurrency, 1);
  assert(Object.values(config.flags).every((flag) => flag === false));
  for (const provider of Object.values(config.providers)) {
    assert.equal(provider.modelId, null);
    assert.equal(provider.tierVerified, false);
    assert.equal(provider.quotaVerified, false);
  }
  assert(fs.existsSync(path.join(root, config.credentialFile)), 'Credential file does not exist');
  const gitArgs = ['-c', `safe.directory=${root.replaceAll('\\', '/')}`];
  const ignored = spawnSync('git', [...gitArgs, 'check-ignore', '-q', '--', config.credentialFile], { cwd: root });
  assert.equal(ignored.status, 0, 'Credential file must be Git ignored');
  const tracked = spawnSync('git', [...gitArgs, 'ls-files', '--', config.credentialFile], { cwd: root, encoding: 'utf8' });
  assert.equal(tracked.status, 0);
  assert.equal(tracked.stdout.trim(), '', 'Credential file must not be tracked');
  const corpus = readJson(config.evaluation.corpusFile);
  const corpusBytes = fs.readFileSync(path.join(root, config.evaluation.corpusFile));
  const frozen = readJson('scripts/fixtures/m5-freeze.json');
  assert.equal(frozen.corpusSha256, hash(corpusBytes), 'Frozen corpus changed');
  assert.equal(frozen.configSha256, hash(fs.readFileSync(path.join(root, 'scripts/fixtures/m5-provider-config.json'))), 'Frozen config changed');
  assert.equal(corpus.classification, 'TECHNICAL_DEVELOPMENT_EVIDENCE');
  assert.equal(corpus.humanValidation, 'HUMAN VALIDATION PENDING');
  const ids = new Set();
  for (const source of corpus.sources) {
    assert.equal(source.dataClass, 'SYNTHETIC');
    assert(source.id && source.version && source.locator && source.text);
    assert(source.origin && source.rights.includes('free-tier provider transfer after Phase B confirmation'));
    assert.equal(ids.has(source.id), false, 'Duplicate source ID');
    ids.add(source.id);
    assert.equal(frozen.sourceSha256[source.id], hash(source.text));
  }
  const taskIds = new Set();
  for (const task of corpus.tasks) {
    assert.equal(taskIds.has(task.id), false, 'Duplicate task ID');
    taskIds.add(task.id);
    assert(['development', 'held-out'].includes(task.split));
    assert(task.sourceIds.every((id) => ids.has(id)), 'Unknown context source');
    assert(task.input && task.expected && task.manualBaseline);
    if (task.expected.facts) assert(task.expected.facts.every((fact) => task.sourceIds.includes(fact.sourceId)), 'Fact oracle cites unselected context');
    if (task.expected.relevantIds) assert(task.expected.relevantIds.every((id) => ids.has(id)));
  }
  const count = (kind, split) => corpus.tasks.filter((task) => task.kind === kind && (!split || task.split === split)).length;
  assert.equal(count('creator'), 24);
  assert.equal(count('creator', 'held-out'), 8);
  assert.equal(count('learner', 'held-out'), 30);
  assert.equal(count('discovery'), 40);
  assert.equal(count('discovery', 'held-out'), 20);
  console.log(JSON.stringify({ phase: 'A', offline: 'PASS', credentialFile: config.credentialFile, gitIgnored: true, tracked: false, sourceCount: ids.size, taskCount: taskIds.size, corpusSha256: frozen.corpusSha256, providerCalls: 0, s0: 'NOT_READY' }));
} catch {
  // Do not emit raw exception messages: future local file errors may contain data.
  console.error('M5_OFFLINE_PREFLIGHT_FAILED');
  process.exitCode = 1;
}
