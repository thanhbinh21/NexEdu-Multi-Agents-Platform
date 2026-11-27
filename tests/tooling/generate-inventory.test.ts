import { describe, it, expect } from 'vitest';
import {
  extractControllerRoutes,
  scanKafkaTopics,
  generateInventory,
} from '../../scripts/verification/generate-inventory.js';

describe('Inventory Scanner', () => {
  it('parses a single string prefix in @Controller("api/health")', () => {
    const code = [
      "@Controller('api/health')",
      'export class HealthController {',
      '  @Get()',
      '  getHealth() {}',
      '}',
    ].join('\n');
    const result = extractControllerRoutes(code, 'health.controller.ts');
    expect(result).toEqual([
      {
        controller: 'health.controller.ts',
        path: 'api/health',
        routes: ['@Get()'],
      },
    ]);
  });

  it('parses an array prefix and creates entries for both paths', () => {
    const code = [
      "@Controller(['api/quiz', 'ai/api/quiz'])",
      'export class AssessmentQuizController {',
      "  @Post('submit')",
      '  submit() {}',
      "  @Get('history')",
      '  getHistory() {}',
      '}',
    ].join('\n');
    const result = extractControllerRoutes(code, 'assessment.controller.ts');
    expect(result).toHaveLength(2);
    expect(result[0].path).toBe('api/quiz');
    expect(result[0].routes).toEqual(["@Post('submit')", "@Get('history')"]);
    expect(result[1].path).toBe('ai/api/quiz');
    expect(result[1].routes).toEqual(["@Post('submit')", "@Get('history')"]);
  });

  it('handles an empty controller prefix', () => {
    const code = [
      '@Controller()',
      'export class RootController {',
      "  @Get('health')",
      '  health() {}',
      '}',
    ].join('\n');
    const result = extractControllerRoutes(code, 'root.controller.ts');
    expect(result).toEqual([
      {
        controller: 'root.controller.ts',
        path: '',
        routes: ["@Get('health')"],
      },
    ]);
  });

  it('scans Kafka topics from the shared client package', () => {
    const topics = scanKafkaTopics();
    expect(topics).toContain('learning.enrollment.created');
    expect(topics).toContain('payment.order.completed');
    expect(topics).toContain('system.dead-letter');
  });

  it('generates a complete and stable inventory', () => {
    const first = generateInventory();
    const second = generateInventory();
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.schemaVersion).toBe('1.1.0');
    expect(first.workspaces.length).toBe(14);
    expect(first.workspaces.map(({ name }) => name)).toContain('@lms/ai-service');
    expect(first.workspaces.map(({ name }) => name)).toContain('@lms/platform-service');
    expect(first.kafkaTopics.length).toBeGreaterThan(0);
  });
});
