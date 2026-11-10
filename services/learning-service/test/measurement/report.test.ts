import { describe, expect, it } from 'vitest';
import { escapeCsvField, generateCsvReport, generateMarkdownReport } from '../../src/modules/measurement/report.js';
import type { MeasurementMetricResult, MeasurementRunManifest } from '@lms/types';

describe('Measurement Report & CSV Sanitization (P17-05)', () => {
  it('escapes formula injection characters in CSV fields', () => {
    expect(escapeCsvField('=SUM(A1:A10)')).toBe(`'=SUM(A1:A10)`);
    expect(escapeCsvField('+12345')).toBe(`'+12345`);
    expect(escapeCsvField('-12345')).toBe(`'-12345`);
    expect(escapeCsvField('@evil')).toBe(`'@evil`);
    expect(escapeCsvField('\tcmd')).toBe(`'\tcmd`);
    expect(escapeCsvField('normal text')).toBe('normal text');
    expect(escapeCsvField('hello, world')).toBe('"hello, world"');
  });

  it('generates well-structured Markdown report with boundary notice', () => {
    const manifest: MeasurementRunManifest = {
      runId: 'run-test-md',
      environmentAlias: 'development',
      sourceRevision: 'HEAD',
      contentVersion: 'pack-v4',
      policyVersion: 'goal-v1',
      measurementDefinitionVersion: '1.0.0',
      cutoffAt: '2026-09-09T00:00:00.000Z',
      createdAt: '2026-09-09T00:05:00.000Z',
    };

    const metrics: MeasurementMetricResult[] = [
      {
        key: 'METRIC_JOURNEY_COVERAGE',
        name: 'Goal Journey Coverage',
        definitionVersion: '1.0.0',
        status: 'AVAILABLE',
        value: 85.5,
        numerator: 17,
        denominator: 20,
        excludedCount: 2,
        missingCount: 3,
        missingBreakdown: {
          OBSERVED_VALID: 17,
          WINDOW_NOT_OPEN: 0,
          WINDOW_INCOMPLETE: 2,
          MISSING_AFTER_WINDOW: 1,
          INVALID_PROVENANCE: 0,
          CONTAMINATED: 0,
          NOT_INSTRUMENTED: 0,
        },
        unit: 'PERCENT',
        interpretationBoundary: 'Technical coverage check.',
      },
    ];

    const md = generateMarkdownReport(manifest, metrics);
    expect(md).toContain('# Learning Outcome Measurement Report (Phase 17)');
    expect(md).toContain('BOUNDARY NOTICE');
    expect(md).toContain('METRIC_JOURNEY_COVERAGE');
    expect(md).toContain('85.5 %');
    expect(md).toContain('`OBSERVED_VALID`: 17');
  });
});
