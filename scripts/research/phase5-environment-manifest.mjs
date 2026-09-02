import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

const dirty = git(['status', '--porcelain']);
if (dirty && process.env.PHASE5_ALLOW_DIRTY !== 'true') {
  throw new Error('Phase 5 environment manifest requires a clean Git worktree');
}
const lockChecksum = createHash('sha256').update(readFileSync('pnpm-lock.yaml')).digest('hex');
const repoRoot = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const prismaPackage = JSON.parse(readFileSync(path.join(repoRoot, 'node_modules', 'prisma', 'package.json'), 'utf8'));
const pnpmUserAgent = process.env.npm_config_user_agent?.match(/(?:^|\s)pnpm\/([^\s]+)/)?.[1];
const pnpmVersion = pnpmUserAgent ?? execFileSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim();
const manifest = {
  sourceRevision: git(['rev-parse', 'HEAD']),
  dirty: Boolean(dirty),
  lockChecksum,
  os: `${process.platform}-${process.arch}`,
  node: process.version,
  pnpm: pnpmVersion,
  prisma: prismaPackage.version,
};
console.log(JSON.stringify(manifest, null, 2));
