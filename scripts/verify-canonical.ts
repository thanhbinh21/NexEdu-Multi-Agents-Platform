import fs from 'node:fs';
import path from 'node:path';
import { CANONICAL_GOAL_PACKS } from './seed/canonical-content.js';

const root = process.cwd();
const ownerId = process.env.NEXEDU_CANONICAL_OWNER_ID || 'nexedu-demo-instructor';
const courseUrl = (process.env.NEXEDU_COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/, '');
const learningUrl = (process.env.NEXEDU_LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');

function localEnv(service: string, key: string): string | undefined {
  const file = path.join(root, 'services', `${service}-service`, '.env');
  if (!fs.existsSync(file)) return undefined;
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((value) => value.trim().startsWith(`${key}=`));
  return line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}

function internalSecret(): string {
  const secret = process.env.INTERNAL_SERVICE_SECRET || localEnv('learning', 'INTERNAL_SERVICE_SECRET') || localEnv('course', 'INTERNAL_SERVICE_SECRET');
  if (!secret) throw new Error('Missing INTERNAL_SERVICE_SECRET for Learning producer verification');
  return secret;
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null) as { message?: string } | null;
  if (!response.ok) throw new Error(`${response.status} ${body?.message || url}`);
  return body as T;
}

type Pack = {
  key: string;
  versionId: string;
  version: number;
  goalId: string;
  units: Array<{ key: string; courseId: string }>;
  requirements: Array<{ unitKeys?: string[]; criteria?: Array<{ source?: string; producerVersionId?: string; itemKeys?: string[]; rubricKeys?: string[] }> }>;
};

type Opportunity = { slug: string; status: string; learningUnitIds?: string[] };

async function main() {
const trace = `canonical-verify-${Date.now()}`;
const creatorHeaders = {
  'Content-Type': 'application/json',
  'x-user-id': ownerId,
  'x-user-role': 'CREATOR',
  'x-trace-id': trace,
};

const packsResponse = await json<{ success: boolean; data: Pack[] }>(`${courseUrl}/api/goal-packs?limit=50`, { headers: creatorHeaders });
const expectedKeys = CANONICAL_GOAL_PACKS.map((pack) => pack.key);
const packs = expectedKeys.map((key) => packsResponse.data.find((pack) => pack.key === key));
if (packs.some((pack) => !pack || pack.version < 1 || pack.units.length < 3)) {
  throw new Error('Expected four published canonical packs with at least three units each');
}

const learningHeaders = {
  ...creatorHeaders,
  'x-internal-call': 'canonical-verifier',
  'x-internal-secret': internalSecret(),
};
const producerStatuses: string[] = [];
for (const pack of packs as Pack[]) {
  const unitByKey = new Map(pack.units.map((unit) => [unit.key, unit]));
  const producer = { objective: [] as Array<{ versionId: string; courseId: string; itemKeys: string[] }>, practical: [] as Array<{ definitionId: string; rubricKeys: string[]; goalId: string }>, retrieval: [] as Array<{ definitionId: string }> };
  for (const requirement of pack.requirements || []) {
    const courseId = (requirement.unitKeys || []).map((key) => unitByKey.get(key)?.courseId).find(Boolean);
    for (const criterion of requirement.criteria || []) {
      if (!criterion.producerVersionId) throw new Error(`Missing producer reference in ${pack.key}`);
      if (criterion.source === 'OBJECTIVE' && courseId) producer.objective.push({ versionId: criterion.producerVersionId, courseId, itemKeys: criterion.itemKeys || [] });
      if (criterion.source === 'PRACTICAL') producer.practical.push({ definitionId: criterion.producerVersionId, rubricKeys: criterion.rubricKeys || [], goalId: pack.goalId });
      if (criterion.source === 'RETRIEVAL') producer.retrieval.push({ definitionId: criterion.producerVersionId });
    }
  }
  const preflight = await json<{ success: boolean; data: { status: string; blockers: unknown[] } }>(`${learningUrl}/internal/goal-pack-producers/preflight`, {
    method: 'POST', headers: learningHeaders, body: JSON.stringify(producer),
  });
  producerStatuses.push(`${pack.key}:${preflight.data.status}`);
  if (preflight.data.status !== 'READY' || preflight.data.blockers.length > 0) throw new Error(`Producer preflight blocked for ${pack.key}`);
}

const opportunities = await json<{ success: boolean; data: Opportunity[] }>(`${courseUrl}/api/technology-opportunities/mine`, { headers: creatorHeaders });
const expectedOpportunitySlugs = expectedKeys.map((key) => `canonical-${key.toLowerCase().replaceAll('_', '-')}`);
const canonicalOpportunities = expectedOpportunitySlugs.map((slug) => opportunities.data.find((opportunity) => opportunity.slug === slug));
if (canonicalOpportunities.some((opportunity) => !opportunity || opportunity.status !== 'PUBLISHED' || !opportunity.learningUnitIds?.length)) {
  throw new Error('Expected four published canonical technology opportunities linked to learning units');
}
const verifiedOpportunities = canonicalOpportunities as Opportunity[];

console.log(JSON.stringify({ status: 'READY', packs: expectedKeys.map((key) => `${key}:PUBLISHED`), producerStatuses, opportunities: verifiedOpportunities.map((opportunity) => `${opportunity.slug}:PUBLISHED`) }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
