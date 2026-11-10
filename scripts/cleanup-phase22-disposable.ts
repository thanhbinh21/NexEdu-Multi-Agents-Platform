import { PrismaClient as AuthPrisma } from '../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../services/catalog-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../services/learning-service/src/generated/prisma/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from './lib/development-targets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = 'phase22-disposable';
const CREATOR_ID = '22222222-2222-4222-8222-222222222221';
const LEARNER_ID = '22222222-2222-4222-8222-222222222222';
const COURSE_ID = '22222222-2222-4222-8222-222222222224';
const PACK_ID = 'phase22-disposable-pack';
const developmentTargets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'learning']);
const targetByService = new Map(developmentTargets.map((target) => [target.service, target]));

function readEnvFile(service: string, key: string): string | undefined {
  const serviceDirectory = service === 'course' ? 'catalog-service' : `${service}-service`;
  const filePath = path.join(ROOT, 'services', serviceDirectory, '.env');
  if (!fs.existsSync(filePath)) return undefined;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [candidate, ...rest] = trimmed.split('=');
    if (candidate === key) return rest.join('=').trim().replace(/^['"]|['"]$/g, '');
  }
  return undefined;
}

function databaseUrl(service: string): string | undefined {
  const raw = targetByService.get(service)?.connectionString;
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.set('connection_limit', '1');
    parsed.searchParams.set('pool_timeout', '30');
    return parsed.toString();
  } catch {
    return raw;
  }
}

const authUrl = databaseUrl('auth');
const courseUrl = databaseUrl('course');
const learningUrl = databaseUrl('learning');
if (!authUrl || !courseUrl || !learningUrl) throw new Error('Missing auth/course/learning database URLs.');

const auth = new AuthPrisma({ datasources: { db: { url: authUrl } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: courseUrl } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: learningUrl } } }) as any;

async function main() {
  // Delete learner-owned runtime state first, then the enrollment and producers.
  await learning.spacedReviewAttempt.deleteMany({ where: { userId: { in: [CREATOR_ID, LEARNER_ID] } } });
  await learning.spacedReviewItem.deleteMany({ where: { userId: { in: [CREATOR_ID, LEARNER_ID] } } });
  await learning.enrollment.deleteMany({ where: { courseId: COURSE_ID } });
  await learning.practicalTask.deleteMany({ where: { id: 'phase22-disposable-practical' } });
  await learning.retrievalDefinition.deleteMany({ where: { id: 'phase22-disposable-retrieval-v1' } });
  await learning.assessment.deleteMany({ where: { id: 'phase22-disposable-assessment' } });

  // LearningUnit references CourseVersion/LessonVersion with RESTRICT, so units go first.
  await course.technologyOpportunity.deleteMany({ where: { slug: `${PREFIX}-opportunity` } });
  await course.learningUnit.deleteMany({ where: { packVersion: { packId: PACK_ID } } });
  await course.goalLearningPackVersion.deleteMany({ where: { packId: PACK_ID } });
  await course.goalLearningPack.deleteMany({ where: { id: PACK_ID } });
  await course.courseVersion.deleteMany({ where: { courseId: COURSE_ID } });
  await course.course.deleteMany({ where: { id: COURSE_ID } });

  await auth.instructorRequest.deleteMany({ where: { userId: { in: [CREATOR_ID, LEARNER_ID] } } });
  await auth.user.deleteMany({ where: { id: { in: [CREATOR_ID, LEARNER_ID] } } });

  const [userCount, requestCount, opportunityCount, packCount, packVersionCount, unitCount, courseCount, enrollmentCount, assessmentCount, practicalCount, retrievalCount] = await Promise.all([
    auth.user.count({ where: { id: { in: [CREATOR_ID, LEARNER_ID] } } }),
    auth.instructorRequest.count({ where: { userId: { in: [CREATOR_ID, LEARNER_ID] } } }),
    course.technologyOpportunity.count({ where: { slug: `${PREFIX}-opportunity` } }),
    course.goalLearningPack.count({ where: { id: PACK_ID } }),
    course.goalLearningPackVersion.count({ where: { packId: PACK_ID } }),
    course.learningUnit.count({ where: { packVersion: { packId: PACK_ID } } }),
    course.course.count({ where: { id: COURSE_ID } }),
    learning.enrollment.count({ where: { courseId: COURSE_ID } }),
    learning.assessment.count({ where: { id: 'phase22-disposable-assessment' } }),
    learning.practicalTask.count({ where: { id: 'phase22-disposable-practical' } }),
    learning.retrievalDefinition.count({ where: { id: 'phase22-disposable-retrieval-v1' } }),
  ]);
  console.log(JSON.stringify({
    prefix: PREFIX,
    cleaned: true,
    remaining: { userCount, requestCount, opportunityCount, packCount, packVersionCount, unitCount, courseCount, enrollmentCount, assessmentCount, practicalCount, retrievalCount },
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]);
  });
