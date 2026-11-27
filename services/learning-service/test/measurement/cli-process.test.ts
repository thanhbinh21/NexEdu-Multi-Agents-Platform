import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

describe('18-A6: Real CLI Process Invocation (metrics-learning.ts)', () => {
  it('fails with clear error when --manifest or --population is omitted (R18-02 / M17-01)', async () => {
    const scriptPath = path.resolve(__dirname, '../../src/scripts/measurement/metrics-learning.ts');
    const tsxBin = path.resolve(__dirname, '../../node_modules/.bin/tsx.cmd');

    try {
      await execFileAsync(tsxBin, [scriptPath, 'capture'], { shell: true });
      expect.unreachable('Should have failed without manifest/population');
    } catch (err: any) {
      const output = String(err.stderr || '') + String(err.stdout || '') + String(err.message || '');
      expect(output).toMatch(/Both --manifest and --population are strictly required/i);
    }
  }, 15000);

  it('runs report command on bundle and verifies integrity offline', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cli-proc-'));
    const bundleDir = path.join(tmpDir, 'bundle');
    const outDir = path.join(tmpDir, 'report');
    await fs.mkdir(bundleDir, { recursive: true });

    const manifest = {
      runId: 'proc-test-run',
      environmentAlias: 'test',
      sourceRevision: 'HEAD',
      contentVersion: 'pack-v4',
      policyVersion: 'goal-v1',
      measurementDefinitionVersion: '1.0.0',
      cutoffAt: '2026-09-09T12:00:00.000Z',
      createdAt: '2026-09-09T12:05:00.000Z',
    };

    const population = {
      manifestVersion: '1.0.0',
      runId: 'proc-test-run',
      subjects: [
        { subjectId: 'subj-proc-01', populationClass: 'FIXTURE', goalPlanIds: ['gp-proc-01'] },
      ],
    };

    const dataDict = { version: '1.1.0' };
    const evidenceStr = '';
    const effortStr = '';
    const journeyStr = '';

    const crypto = await import('node:crypto');
    const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

    const manifestStr = JSON.stringify(manifest, null, 2);
    const populationStr = JSON.stringify(population, null, 2);
    const dataDictStr = JSON.stringify(dataDict, null, 2);

    await fs.writeFile(path.join(bundleDir, 'manifest.json'), manifestStr, 'utf-8');
    await fs.writeFile(path.join(bundleDir, 'population.json'), populationStr, 'utf-8');
    await fs.writeFile(path.join(bundleDir, 'data-dictionary.json'), dataDictStr, 'utf-8');
    await fs.writeFile(path.join(bundleDir, 'evidence-records.jsonl'), evidenceStr, 'utf-8');
    await fs.writeFile(path.join(bundleDir, 'effort-intervals.jsonl'), effortStr, 'utf-8');
    await fs.writeFile(path.join(bundleDir, 'journey-events.jsonl'), journeyStr, 'utf-8');

    const fileHashes = {
      'manifest.json': sha(manifestStr),
      'population.json': sha(populationStr),
      'data-dictionary.json': sha(dataDictStr),
      'evidence-records.jsonl': sha(evidenceStr),
      'effort-intervals.jsonl': sha(effortStr),
      'journey-events.jsonl': sha(journeyStr),
    };

    const validation = {
      bundleFormatVersion: '1.1.0',
      manifest,
      dataDictionaryVersion: '1.1.0',
      records: { goalPlansCount: 0, evidenceRecordsCount: 0, effortIntervalsCount: 0, outcomeObservationsCount: 0 },
      fileHashes,
      overallBundleHash: sha(Object.values(fileHashes).join(':')),
    };

    await fs.writeFile(path.join(bundleDir, 'bundle-validation.json'), JSON.stringify(validation, null, 2), 'utf-8');

    const scriptPath = path.resolve(__dirname, '../../src/scripts/measurement/metrics-learning.ts');
    const tsxBin = path.resolve(__dirname, '../../node_modules/.bin/tsx.cmd');

    const { stdout } = await execFileAsync(
      tsxBin,
      [scriptPath, 'report', `--bundle=${bundleDir}`, `--out=${outDir}`],
      { shell: true },
    );

    expect(stdout).toContain('Bundle integrity verified successfully');
    expect(stdout).toContain('Report generated');

    const reportMd = await fs.readFile(path.join(outDir, 'report.md'), 'utf-8');
    expect(reportMd).toContain('SYNTHETIC — INSTRUMENTATION ONLY');

    await fs.rm(tmpDir, { recursive: true, force: true });
  }, 20000);
});
