export function assertPlatformRuntimeEnabled(env: NodeJS.ProcessEnv = process.env): void {
  if (env.PLATFORM_RUNTIME_ENABLED !== 'true') {
    throw new Error('PLATFORM_RUNTIME_DISABLED');
  }
}
