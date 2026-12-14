import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createDeploymentPlan, executeDeploymentPlan } from '../../scripts/operations/deploy-production.mjs';

const images = Object.fromEntries(['AUTH', 'CATALOG', 'LEARNING', 'PAYMENT', 'PLATFORM', 'AI', 'WEB'].map(owner => [
  `${owner}_IMAGE`, `ghcr.io/nexedu/${owner.toLowerCase()}@sha256:${'a'.repeat(64)}`,
]));

describe('production deployment authorization', () => {
  it('prepares images and configuration without starting writers or migrations', () => {
    const plan = createDeploymentPlan([], images);
    expect(plan.env.OTEL_SDK_DISABLED).toBe('false');
    expect(plan.env.MONITORING_MODE).toBe('full');
    expect(plan.commands.some(command => command.includes('pull'))).toBe(true);
    expect(plan.commands.flat()).not.toContain('up');
    expect(plan.commands.flat().join(' ')).not.toContain('migrate');
  });

  it('rejects start until the separate P3 cutover approval exists', () => {
    expect(() => createDeploymentPlan(['--start'], images)).toThrow('P3_CUTOVER_APPROVED');
    const plan = createDeploymentPlan(['--start'], { ...images, P3_CUTOVER_APPROVED: 'true' });
    const start = plan.commands.find(command => command.includes('up'))!;
    expect(start).toContain('--no-build');
    expect(start).toContain('redis-cache');
    expect(start).toContain('redis-auth');
    expect(start).toContain('course-transcription-worker');
    expect(start).not.toContain('grafana');
    expect(plan.commands.flat().join(' ')).not.toContain('migrate');
  });

  it('keeps optional monitoring out of the business deployment and rejects the retired tunnel', () => {
    const plan = createDeploymentPlan(['--start'], { ...images, P3_CUTOVER_APPROVED: 'true' });
    expect(plan.commands.flat()).not.toContain('--profile');
    expect(plan.monitoringCommands.at(-1)).toEqual(expect.arrayContaining([
      '--profile', 'monitoring', 'up', '--no-deps', 'otel-collector', 'prometheus', 'jaeger', 'grafana',
    ]));
    expect(plan.monitoringCommands.flat()).not.toContain('web-client');
    expect(() => createDeploymentPlan(['--monitoring', 'remote'], images)).toThrow('off or full');
    expect(() => createDeploymentPlan(['--monitoring', 'typo'], images)).toThrow('off or full');
  });

  it('starts business services even if Grafana credentials are missing or an OBS pull fails', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-obs-'));
    const file = path.join(dir, 'grafana.env');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const plan = createDeploymentPlan(['--start'], { ...images, P3_CUTOVER_APPROVED: 'true', OBSERVABILITY_ENV_FILE: file });
      const calls: string[][] = [];
      const run = (_: string, args: string[]) => {
        calls.push(args);
        return { status: args.includes('grafana') && args.includes('pull') ? 1 : 0 };
      };
      executeDeploymentPlan(plan, run);
      expect(calls.some(args => args.includes('up') && args.includes('web-client'))).toBe(true);
      expect(calls.flat()).not.toContain('--profile');
      fs.writeFileSync(file, 'GF_SECURITY_ADMIN_USER=test\nGF_SECURITY_ADMIN_PASSWORD=fixture');
      executeDeploymentPlan(plan, run);
      expect(calls.some(args => args.includes('pull') && args.includes('grafana'))).toBe(true);
      expect(calls.filter(args => args.includes('up'))).toHaveLength(2);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(() => executeDeploymentPlan(plan, () => ({ status: 1 }))).toThrow();
    } finally {
      warn.mockRestore();
      fs.rmSync(dir, { recursive: true });
    }
  });

  it('refuses floating or missing image refs before any Docker operation', () => {
    expect(() => createDeploymentPlan([], {})).toThrow('AUTH_IMAGE');
    expect(() => createDeploymentPlan([], { ...images, AUTH_IMAGE: 'ghcr.io/nexedu/auth:latest' })).toThrow('AUTH_IMAGE');
    expect(() => createDeploymentPlan(['--unknown'], images)).toThrow();
  });

  it('stops existing monitoring containers without reading inactive Grafana credentials', () => {
    const calls: string[][] = [];
    const plan = createDeploymentPlan(['--start', '--monitoring', 'off'], { ...images, P3_CUTOVER_APPROVED: 'true' });
    executeDeploymentPlan(plan, (command: string, args: string[]) => {
      calls.push([command, ...args]);
      return { status: 0, stdout: args.includes('ps') ? 'abc123\n' : '' };
    });
    expect(calls).toContainEqual(['docker', 'stop', 'abc123']);
    expect(calls.some(call => call.includes('stop') && call.includes('compose'))).toBe(false);
    expect(calls.findIndex(call => call.includes('stop'))).toBeLessThan(calls.findIndex(call => call.includes('up')));
  });
});
