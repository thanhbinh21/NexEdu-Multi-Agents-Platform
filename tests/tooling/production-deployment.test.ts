import { describe, expect, it } from 'vitest';
import { createDeploymentPlan, executeDeploymentPlan } from '../../scripts/operations/deploy-production.mjs';

const images = Object.fromEntries(['AUTH', 'CATALOG', 'LEARNING', 'PAYMENT', 'PLATFORM', 'AI', 'WEB'].map(owner => [
  `${owner}_IMAGE`, `ghcr.io/nexedu/${owner.toLowerCase()}@sha256:${'a'.repeat(64)}`,
]));

describe('production deployment authorization', () => {
  it('prepares images and configuration without starting writers or migrations', () => {
    const plan = createDeploymentPlan([], images);
    expect(plan.env.OTEL_SDK_DISABLED).toBe('true');
    expect(plan.env.MONITORING_MODE).toBe('off');
    expect(plan.commands.some(command => command.includes('pull'))).toBe(true);
    expect(plan.commands.flat()).not.toContain('up');
    expect(plan.commands.flat().join(' ')).not.toContain('migrate');
  });

  it('rejects start until the separate P3 cutover approval exists', () => {
    expect(() => createDeploymentPlan(['--start'], images)).toThrow('P3_CUTOVER_APPROVED');
    const plan = createDeploymentPlan(['--start'], { ...images, P3_CUTOVER_APPROVED: 'true' });
    const start = plan.commands.find(command => command.includes('up'))!;
    expect(start).toContain('--no-build');
    expect(start).toContain('course-transcription-worker');
    expect(start).not.toContain('grafana');
    expect(plan.commands.flat().join(' ')).not.toContain('migrate');
  });

  it('enables monitoring only when selected, without silently changing mode', () => {
    const plan = createDeploymentPlan(['--monitoring', 'full'], images);
    expect(plan.env.OTEL_SDK_DISABLED).toBe('false');
    expect(plan.commands.find(command => command.includes('config'))).toContain('monitoring');
    expect(() => createDeploymentPlan(['--monitoring', 'typo'], images)).toThrow('off or full');
  });

  it('starts remote telemetry without deploying monitoring containers or migrations', () => {
    const plan = createDeploymentPlan(['--start'], { ...images, MONITORING_MODE: 'remote', P3_CUTOVER_APPROVED: 'true' });
    expect(plan.env.OTEL_SDK_DISABLED).toBe('false');
    expect(plan.commands.flat()).not.toContain('--profile');
    expect(plan.commands.flat()).toContain('docker-compose.remote.yml');
    expect(plan.commands.flat()).not.toContain('grafana');
  });

  it('refuses floating or missing image refs before any Docker operation', () => {
    expect(() => createDeploymentPlan([], {})).toThrow('AUTH_IMAGE');
    expect(() => createDeploymentPlan([], { ...images, AUTH_IMAGE: 'ghcr.io/nexedu/auth:latest' })).toThrow('AUTH_IMAGE');
    expect(() => createDeploymentPlan(['--unknown'], images)).toThrow();
  });

  it('stops existing monitoring containers without reading inactive Grafana credentials', () => {
    const calls: string[][] = [];
    const plan = createDeploymentPlan(['--start'], { ...images, P3_CUTOVER_APPROVED: 'true' });
    executeDeploymentPlan(plan, (command: string, args: string[]) => {
      calls.push([command, ...args]);
      return { status: 0, stdout: args.includes('ps') ? 'abc123\n' : '' };
    });
    expect(calls).toContainEqual(['docker', 'stop', 'abc123']);
    expect(calls.some(call => call.includes('stop') && call.includes('compose'))).toBe(false);
    expect(calls.findIndex(call => call.includes('stop'))).toBeLessThan(calls.findIndex(call => call.includes('up')));
  });
});
