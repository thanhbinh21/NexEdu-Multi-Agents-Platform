#!/usr/bin/env node

import { DEVELOPMENT_SERVICES, resolveDevelopmentTarget, resolveDevelopmentTargets, verifyDevelopmentTargets } from './lib/development-targets.mjs';

const args = process.argv.slice(2);
const connect = args.includes('--connect');
const serviceIndex = args.indexOf('--service');
const service = serviceIndex >= 0 ? args[serviceIndex + 1] : undefined;
if (service === 'platform') {
  process.stderr.write('[development-env] Platform release target and baseline are pending Phase 2 binding. Use the existing serving release for Development.\n');
  process.exit(1);
}
if (serviceIndex >= 0 && (!service || !DEVELOPMENT_SERVICES.includes(service))) {
  process.stderr.write('Usage: node scripts/assert-development-env.mjs [--service <owner>] [--connect]\n');
  process.exit(2);
}

try {
  const targets = service ? [resolveDevelopmentTarget(service)] : resolveDevelopmentTargets();
  if (connect) await verifyDevelopmentTargets(targets);
  for (const target of targets) {
    const identity = target.kind === 'local'
      ? `local host=${target.host}:${target.port}`
      : `project=${target.projectId} branch=${target.branchId} endpoint=${target.endpointId} (${target.endpointType})`;
    process.stdout.write(`[development-env] ${target.service}: ${identity} database=${target.database} schema=${target.schema}${connect ? ' read-only verified' : ' configured'}\n`);
  }
} catch (error) {
  process.stderr.write(`[development-env] ${error instanceof Error ? error.message : 'target validation failed'}\n`);
  process.exit(1);
}
