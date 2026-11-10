import '../../lib/load-env.js';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { TranscriptionModule } from '../../modules/transcription/transcription.module.js';
process.env.COURSE_TRANSCRIPTION_WORKER_MODE = 'standalone';
const app = await NestFactory.createApplicationContext(TranscriptionModule);
app.enableShutdownHooks();
// Keep the standalone worker alive; module timers are unref'ed in HTTP mode.
const keepAlive = setInterval(() => {}, 60_000);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => { clearInterval(keepAlive); await app.close(); });
