import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { PrismaClient as CoursePrisma } from '../../services/course-service/src/generated/prisma/index.js';
import { PrismaClient as LearningPrisma } from '../../services/learning-service/src/generated/prisma/index.js';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const PREFIX = 'nexedu-canonical';
const now = new Date('2026-09-22T09:00:00.000Z');
const day = (daysAgo: number, hours = 0) => new Date(now.getTime() - (daysAgo * 24 + hours) * 3600_000);

function envValue(service: string, key: string): string | undefined {
  const file = path.join(ROOT, 'services', `${service}-service`, '.env');
  if (!fs.existsSync(file)) return undefined;
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((value) => value.trim().startsWith(`${key}=`));
  return line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}

function databaseUrl(service: string): string {
  const value = process.env[`DATABASE_URL_${service.toUpperCase()}`] || envValue(service, 'DIRECT_URL') || envValue(service, 'DATABASE_URL');
  if (!value) throw new Error(`Missing development database URL for ${service}-service`);
  return value;
}

const auth = new AuthPrisma({ datasources: { db: { url: databaseUrl('auth') } } }) as any;
const course = new CoursePrisma({ datasources: { db: { url: databaseUrl('course') } } }) as any;
const learning = new LearningPrisma({ datasources: { db: { url: databaseUrl('learning') } } }) as any;
const id = (suffix: string) => `${PREFIX}-community-${suffix}`;

async function main() {
  const learners = await auth.user.findMany({ where: { id: { startsWith: `${PREFIX}-student-` }, role: 'STUDENT', status: 'ACTIVE' }, orderBy: { id: 'asc' }, take: 6 });
  const creators = await auth.user.findMany({ where: { id: { startsWith: `${PREFIX}-creator` }, role: 'INSTRUCTOR', status: 'ACTIVE' }, orderBy: { id: 'asc' }, take: 3 });
  const courses = await course.course.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'asc' }, take: 6 });
  const news = await course.technologyOpportunity.findMany({ where: { status: 'PUBLISHED', isHidden: false }, orderBy: { publishedAt: 'desc' }, take: 6 });
  if (learners.length < 6 || creators.length < 3 || courses.length < 3 || news.length < 1) {
    throw new Error('Community seed requires canonical users, courses and at least one published news opportunity');
  }

  const topics = ['typescript', 'frontend', 'backend', 'ai', 'learning', 'career'];
  const replyCounts = [0, 1, 2, 3, 1, 2, 0, 1, 2, 3, 1, 2, 0, 2, 3, 1, 3, 3];
  let replies = 0;
  for (let index = 0; index < 18; index += 1) {
    const contextType = index < 6 ? null : index < 12 ? 'COURSE' : 'NEWS';
    const context = contextType === 'COURSE' ? courses[(index - 6) % courses.length] : contextType === 'NEWS' ? news[(index - 12) % news.length] : null;
    const author = index % 4 === 0 ? creators[index % creators.length] : learners[index % learners.length];
    const isHidden = index === 16;
    const isDeleted = index === 17;
    const replyCount = replyCounts[index];
    await learning.question.upsert({
      where: { id: id(`thread-${String(index + 1).padStart(2, '0')}`) },
      update: {
        courseId: contextType === 'COURSE' ? context.id : null,
        courseVersionId: null,
        enrollmentId: null,
        userId: author.id,
        title: `${contextType === 'NEWS' ? 'Tech News' : 'Community'}: ${topics[index % topics.length]} discussion ${index + 1}`,
        content: `Development fixture ${index + 1}: chia sẻ bối cảnh, điều đã thử và câu hỏi cần trao đổi về ${topics[index % topics.length]}.`,
        kind: index % 3 === 0 ? 'QUESTION' : 'DISCUSSION',
        visibility: 'PUBLIC',
        topicKey: topics[index % topics.length],
        tags: [topics[index % topics.length], 'development'],
        contextType,
        contextId: context?.id ?? null,
        isAnswered: replyCount > 0,
        isHidden,
        hiddenReason: isHidden ? 'Development moderation fixture' : null,
        deletedAt: isDeleted ? day(1) : null,
        deletedReason: isDeleted ? 'Development soft-delete fixture' : null,
        lockedAt: isHidden || isDeleted ? day(2) : null,
        lockedReason: isHidden || isDeleted ? 'Development moderation fixture' : null,
        createdAt: day(20 - index),
        updatedAt: day(19 - index),
      },
      create: {
        id: id(`thread-${String(index + 1).padStart(2, '0')}`),
        courseId: contextType === 'COURSE' ? context.id : null,
        courseVersionId: null,
        enrollmentId: null,
        userId: author.id,
        title: `${contextType === 'NEWS' ? 'Tech News' : 'Community'}: ${topics[index % topics.length]} discussion ${index + 1}`,
        content: `Development fixture ${index + 1}: chia sẻ bối cảnh, điều đã thử và câu hỏi cần trao đổi về ${topics[index % topics.length]}.`,
        kind: index % 3 === 0 ? 'QUESTION' : 'DISCUSSION',
        visibility: 'PUBLIC',
        topicKey: topics[index % topics.length],
        tags: [topics[index % topics.length], 'development'],
        contextType,
        contextId: context?.id ?? null,
        isAnswered: replyCount > 0,
        isHidden,
        hiddenReason: isHidden ? 'Development moderation fixture' : null,
        deletedAt: isDeleted ? day(1) : null,
        deletedReason: isDeleted ? 'Development soft-delete fixture' : null,
        lockedAt: isHidden || isDeleted ? day(2) : null,
        lockedReason: isHidden || isDeleted ? 'Development moderation fixture' : null,
        createdAt: day(20 - index),
        updatedAt: day(19 - index),
      },
    });

    for (let replyIndex = 0; replyIndex < replyCount; replyIndex += 1) {
      const replyAuthor = replyIndex % 3 === 0 ? creators[replyIndex % creators.length] : learners[(index + replyIndex) % learners.length];
      await learning.answer.upsert({
        where: { id: id(`reply-${String(index + 1).padStart(2, '0')}-${replyIndex + 1}`) },
        update: { questionId: id(`thread-${String(index + 1).padStart(2, '0')}`), enrollmentId: null, userId: replyAuthor.id, userRole: replyAuthor.role, content: `Development reply ${replyIndex + 1} cho thread ${index + 1}.`, isInstructor: replyAuthor.role === 'INSTRUCTOR', isHidden: false, deletedAt: null, deletedReason: null, createdAt: day(18 - index, replyIndex), updatedAt: day(18 - index, replyIndex) },
        create: { id: id(`reply-${String(index + 1).padStart(2, '0')}-${replyIndex + 1}`), questionId: id(`thread-${String(index + 1).padStart(2, '0')}`), enrollmentId: null, userId: replyAuthor.id, userRole: replyAuthor.role, content: `Development reply ${replyIndex + 1} cho thread ${index + 1}.`, isInstructor: replyAuthor.role === 'INSTRUCTOR', createdAt: day(18 - index, replyIndex), updatedAt: day(18 - index, replyIndex) },
      });
      replies += 1;
    }
  }

  const reportThreadId = id('thread-03');
  const reportReplyId = id('reply-03-1');
  await learning.communityReport.upsert({
    where: { id: id('report-open') },
    update: { questionId: reportThreadId, answerId: reportReplyId, reporterId: learners[0].id, reason: 'Development moderation report fixture', status: 'OPEN', resolvedById: null, resolvedAt: null },
    create: { id: id('report-open'), questionId: reportThreadId, answerId: reportReplyId, reporterId: learners[0].id, reason: 'Development moderation report fixture', status: 'OPEN' },
  });
  await learning.communityModerationAction.upsert({
    where: { id: id('moderation-hide') },
    update: { questionId: id('thread-17'), actorId: `${PREFIX}-admin`, action: 'HIDE', reason: 'Development moderation fixture' },
    create: { id: id('moderation-hide'), questionId: id('thread-17'), actorId: `${PREFIX}-admin`, action: 'HIDE', reason: 'Development moderation fixture' },
  });
  console.log(JSON.stringify({ seed: id('v1'), threads: 18, replies, topics: topics.length, courseContexts: 6, newsContexts: 6, moderationFixtures: 2 }, null, 2));
}

main().catch((error) => { process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`); process.exitCode = 1; }).finally(async () => { await Promise.all([auth.$disconnect(), course.$disconnect(), learning.$disconnect()]); });
