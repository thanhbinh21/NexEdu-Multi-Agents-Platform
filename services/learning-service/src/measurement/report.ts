import fs from 'node:fs/promises';
import path from 'node:path';
import type { MeasurementMetricResult, MeasurementRunManifest, MeasurementPopulationClass } from '@lms/types';
import { sha256 } from './capture.js';

export interface ReportArtifacts {
  jsonReport: string;
  csvReport: string;
  markdownReport: string;
}

/**
 * Escapes CSV values to avoid formula injection in Excel / spreadsheets.
 * Values beginning with '=', '+', '-', '@', '\t', '\r' are prefixed with a single quote.
 */
export function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(metrics: MeasurementMetricResult[]): string {
  const headers = [
    'metric_key',
    'metric_name',
    'status',
    'value',
    'unit',
    'numerator',
    'denominator',
    'excluded_count',
    'missing_count',
    'definition_version',
    'interpretation_boundary',
  ];

  const rows = metrics.map((m) => [
    escapeCsvField(m.key),
    escapeCsvField(m.name),
    escapeCsvField(m.status),
    escapeCsvField(m.value),
    escapeCsvField(m.unit),
    escapeCsvField(m.numerator),
    escapeCsvField(m.denominator),
    escapeCsvField(m.excludedCount),
    escapeCsvField(m.missingCount),
    escapeCsvField(m.definitionVersion),
    escapeCsvField(m.interpretationBoundary),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function generateMarkdownReport(
  manifest: MeasurementRunManifest,
  metrics: MeasurementMetricResult[],
  populationClass: MeasurementPopulationClass = 'MAIN_STUDY',
): string {
  const isFixture = populationClass === 'FIXTURE';
  const lines: string[] = [
    `# Learning Outcome Measurement Report (Phase 17)`,
    ``,
    `**Run ID:** \`${manifest.runId}\`  `,
    `**Population Class:** \`${populationClass}\`  `,
    `**Environment:** \`${manifest.environmentAlias}\`  `,
    `**Source Revision:** \`${manifest.sourceRevision}\`  `,
    `**Cutoff Timestamp:** \`${manifest.cutoffAt}\`  `,
    `**Definition Version:** \`${manifest.measurementDefinitionVersion}\`  `,
    ``,
  ];

  if (isFixture) {
    lines.push(
      `> **SYNTHETIC — INSTRUMENTATION ONLY:** Báo cáo này được tạo từ dữ liệu FIXTURE / SYNTHETIC phục vụ kiểm tra kỹ thuật công cụ đo lường. Tuyệt đối không sử dụng làm bằng chứng về hiệu quả học tập (learning effectiveness) hay nghiên cứu trên con người.`,
      ``,
    );
  } else {
    lines.push(
      `> **BOUNDARY NOTICE:** Dữ liệu trong báo cáo này phản ánh kiểm tra tính khả thi và đo lường kỹ thuật. Tuyệt đối không đưa ra các khẳng định về hiệu quả học tập (learning effectiveness), tính ưu việt (superiority) hay retention-lift từ fixture hoặc tập mẫu pilot.`,
      ``,
    );
  }

  lines.push(
    `## Summary of Measured Metrics`,
    ``,
    `| Metric | Status | Value | Denominator | Missing / Excluded | Boundary |`,
    `|---|---|---|---|---|---|`,
  );

  for (const m of metrics) {
    const valDisplay = m.value !== null ? `${m.value} ${m.unit === 'PERCENT' ? '%' : m.unit.toLowerCase()}` : 'N/A';
    lines.push(
      `| **${m.name}** (\`${m.key}\`) | \`${m.status}\` | ${valDisplay} | ${m.denominator} | ${m.missingCount} / ${m.excludedCount} | ${m.interpretationBoundary} |`,
    );
  }

  lines.push(``);
  lines.push(`## Missingness & State Breakdown`);
  lines.push(``);

  for (const m of metrics) {
    lines.push(`### ${m.name} (\`${m.key}\`)`);
    lines.push(`- **Status:** \`${m.status}\``);
    lines.push(`- **Breakdown:**`);
    for (const [state, count] of Object.entries(m.missingBreakdown)) {
      if (count > 0) {
        lines.push(`  - \`${state}\`: ${count}`);
      }
    }
    lines.push(``);
  }

  return lines.join('\n');
}

export async function writeReportArtifacts(
  outputDir: string,
  manifest: MeasurementRunManifest,
  metrics: MeasurementMetricResult[],
  populationClass: MeasurementPopulationClass = 'MAIN_STUDY',
  generatedAt = manifest.createdAt,
  filePrefix = '',
): Promise<{ reportHash: string }> {
  const jsonContent = JSON.stringify({ manifest, populationClass, metrics, generatedAt }, null, 2);
  const csvContent = generateCsvReport(metrics);
  const mdContent = generateMarkdownReport(manifest, metrics, populationClass);

  const pfx = filePrefix ? `${filePrefix}-` : '';
  await fs.writeFile(path.join(outputDir, `${pfx}report.json`), jsonContent, 'utf-8');
  await fs.writeFile(path.join(outputDir, `${pfx}report.csv`), csvContent, 'utf-8');
  await fs.writeFile(path.join(outputDir, `${pfx}report.md`), mdContent, 'utf-8');

  const reportHash = sha256(jsonContent);
  return { reportHash };
}
