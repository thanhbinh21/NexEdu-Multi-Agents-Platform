import { describe, expect, it } from 'vitest';
import { resolveAiServiceConfig } from '../src/config.js';

const databaseUrl = (host: string) => `postgresql://user:password@${host}/neondb?sslmode=require&schema=public`;

describe('AI service runtime configuration', () => {
  it('requires owner-specific URLs and refuses generic database fallback', () => {
    expect(() => resolveAiServiceConfig({
      DATABASE_URL: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL: databaseUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech'),
    })).toThrow(/DATABASE_URL_AI.*DIRECT_URL_AI/);
  });

  it('requires pooled and direct URLs to identify the same AI database', () => {
    expect(() => resolveAiServiceConfig({
      DATABASE_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL_AI: databaseUrl('ep-delicate-recipe-aofisngl.ap-southeast-1.aws.neon.tech'),
    })).toThrow(/same AI database target/);
  });

  it('reports provider route configuration without trusting a caller toggle as dispatch authority', () => {
    const config = resolveAiServiceConfig({
      DATABASE_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech'),
      DIRECT_URL_AI: databaseUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech'),
      AI_PROVIDER_DISPATCH_ENABLED: 'true',
    });
    expect(config).toMatchObject({ port: 3007, providerDispatchConfigured: false });
  });
});
