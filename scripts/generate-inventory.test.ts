import { describe, it, expect } from 'vitest';
import {
  extractControllerRoutes,
  scanKafkaTopics,
  scanPrismaModels,
  scanPrismaMigrations,
  scanWorkspaces,
  generateInventory,
} from './generate-inventory.js';

describe('Inventory Scanner (IMP-010)', () => {
  it('should parse single string prefix in @Controller("api/health")', () => {
    const code = `
      @Controller('api/health')
      export class HealthController {
        @Get()
        getHealth() {}
      }
    `;
    const result = extractControllerRoutes(code, 'health.controller.ts');
    expect(result).toEqual([
      {
        controller: 'health.controller.ts',
        path: 'api/health',
        routes: ['@Get()'],
      },
    ]);
  });

  it('should parse array prefix in @Controller(["api/quiz", "ai/api/quiz"]) and create entries for both paths', () => {
    const code = `
      @Controller(['api/quiz', 'ai/api/quiz'])
      export class AssessmentQuizController {
        @Post('submit')
        submit() {}
        @Get('history')
        getHistory() {}
      }
    `;
    const result = extractControllerRoutes(code, 'assessment.controller.ts');
    expect(result).toHaveLength(2);
    expect(result[0].path).toBe('api/quiz');
    expect(result[0].routes).toEqual(["@Post('submit')", "@Get('history')"]);
    expect(result[1].path).toBe('ai/api/quiz');
    expect(result[1].routes).toEqual(["@Post('submit')", "@Get('history')"]);
  });

  it('should handle empty prefix @Controller() cleanly', () => {
    const code = `
      @Controller()
      export class RootController {
        @Get('health')
        health() {}
      }
    `;
    const result = extractControllerRoutes(code, 'root.controller.ts');
    expect(result).toEqual([
      {
        controller: 'root.controller.ts',
        path: '',
        routes: ["@Get('health')"],
      },
    ]);
  });

  it('should scan Kafka topics from kafka-client package', () => {
    const topics = scanKafkaTopics();
    expect(topics).toContain('learning.enrollment.created');
    expect(topics).toContain('payment.order.completed');
    expect(topics).toContain('system.dead-letter');
  });

  it('should generate complete and stable inventory', () => {
    const inv1 = generateInventory();
    const inv2 = generateInventory();
    expect(JSON.stringify(inv1)).toBe(JSON.stringify(inv2));
    expect(inv1.schemaVersion).toBe('1.1.0');
    expect(inv1.workspaces.length).toBe(14);
    expect(inv1.kafkaTopics.length).toBeGreaterThan(0);
  });
});
