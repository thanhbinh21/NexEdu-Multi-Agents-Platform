import '../lib/load-env.js';
import { logger } from '@lms/logger';
import prisma from '../lib/prisma.js';
import { queueAutoSttForLesson } from '../lib/transcript-jobs.js';

const BATCH_SIZE = Number(process.env.TRANSCRIPT_BACKFILL_BATCH_SIZE || 100);

async function main(): Promise<void> {
  let cursor: string | undefined;
  let processed = 0;
  let queued = 0;

  while (true) {
    const lessons = await prisma.lesson.findMany({
      take: BATCH_SIZE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        content: true,
        videoUrl: true,
        sourceType: true,
        duration: true,
      },
    });

    if (lessons.length === 0) break;

    for (const lesson of lessons) {
      const result = await queueAutoSttForLesson(lesson, 'backfill-transcript-stt');
      processed++;
      if (result.queued) queued++;
    }

    cursor = lessons[lessons.length - 1]?.id;
    logger.info({ processed, queued }, '[TRANSCRIPT-STT-BACKFILL] Batch completed');
  }

  logger.info({ processed, queued }, '[TRANSCRIPT-STT-BACKFILL] Done');
}

main()
  .catch((err) => {
    logger.error({ err }, '[TRANSCRIPT-STT-BACKFILL] Failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
