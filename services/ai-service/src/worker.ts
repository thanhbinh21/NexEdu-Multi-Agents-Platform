import { NestFactory } from '@nestjs/core';

/** Start the shared AI owner module without creating an HTTP listener. */
export async function bootstrapAiWorkerContext() {
  const { AppModule } = await import('./app.module.js');
  return NestFactory.createApplicationContext(AppModule, { logger: false });
}
