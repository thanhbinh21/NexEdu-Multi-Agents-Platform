import { createPhase5CasePool } from './phase5-case-pool.js';
import { freezePhase5ResearchSplit } from './research-split-v2.js';

if (process.argv[1]?.endsWith('phase5-research-split-runner.ts')) {
  const sourceRevision = process.env.P5_SOURCE_REVISION;
  if (!sourceRevision) throw new Error('P5_SOURCE_REVISION is required');
  const splitRevision = process.env.P5_SPLIT_REVISION || 'phase5-split-revision-2';
  process.stdout.write(`${JSON.stringify(freezePhase5ResearchSplit(createPhase5CasePool(), sourceRevision, splitRevision), null, 2)}\n`);
}
