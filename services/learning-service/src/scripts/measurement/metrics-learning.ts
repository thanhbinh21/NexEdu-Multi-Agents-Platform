import fs from 'node:fs/promises';
import path from 'node:path';
import '../../infrastructure/runtime/load-env.js';
import { PrismaClient } from '../../generated/prisma/index.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementPopulationClass,
  MeasurementOutcomeSpecification,
} from '@lms/types';
import { executeCapture, verifyBundleIntegrity } from '../../modules/measurement/capture.js';
import { computeLearningMetrics } from '../../modules/measurement/metrics.js';
import { writeReportArtifacts } from '../../modules/measurement/report.js';
import { validateManifestPair, validateOutcomeSpecifications, validatePopulationManifest, validateRunManifest } from '../../modules/measurement/schemas.js';

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function runCapture(outputDir: string, manifestPath?: string, populationPath?: string, outcomesPath?: string) {
  if (!manifestPath || !populationPath) {
    throw new Error(
      'M17-01 Enforcement: Both --manifest and --population are strictly required for capture. ' +
      'Auto-discovery and automatic assignment of arbitrary users to MAIN_STUDY is forbidden to ensure research boundary integrity.'
    );
  }

  const manifestContent = await fs.readFile(manifestPath, 'utf-8');
  const populationContent = await fs.readFile(populationPath, 'utf-8');

  const runManifestParsed = JSON.parse(manifestContent);
  const populationManifestParsed = JSON.parse(populationContent);

  const pairValidation = validateManifestPair(runManifestParsed, populationManifestParsed);
  if (!pairValidation.success) {
    throw new Error(`Manifest validation failed: ${pairValidation.error}`);
  }

  const runManifest = pairValidation.runManifest;
  const populationManifest = pairValidation.populationManifest;

  let outcomeSpecifications: MeasurementOutcomeSpecification[] | undefined;
  if (outcomesPath) {
    const outcomeContent = await fs.readFile(outcomesPath, 'utf-8');
    const outcomeValidation = validateOutcomeSpecifications(JSON.parse(outcomeContent));
    if (!outcomeValidation.success) {
      throw new Error(`Outcome specification validation failed: ${outcomeValidation.error}`);
    }
    outcomeSpecifications = outcomeValidation.data;
  }

  const prisma = new PrismaClient();
  try {
    console.log(`[metrics:learning] Executing capture for run ${runManifest.runId}...`);
    const bundle = await executeCapture(prisma, {
      runManifest,
      populationManifest,
      outputDir,
      outcomeSpecifications,
    });
    console.log(`[metrics:learning] Capture completed successfully at ${outputDir}`);
    // 18-A5, R18-07: Log only public runId, counts, and cryptographic hashes (never private population)
    console.log(JSON.stringify({
      runId: bundle.manifest.runId,
      dataDictionaryVersion: bundle.dataDictionaryVersion,
      records: bundle.records,
      hashes: bundle.hashes,
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

async function runReport(bundleDir: string, outputDir: string) {
  console.log(`[metrics:learning] Verifying bundle integrity at ${bundleDir}...`);
  // 18-A5, M17-07: Verify all payload file hashes before processing
  await verifyBundleIntegrity(bundleDir);
  console.log(`[metrics:learning] Bundle integrity verified successfully.`);

  const manifestStr = await fs.readFile(path.join(bundleDir, 'manifest.json'), 'utf-8');
  const populationStr = await fs.readFile(path.join(bundleDir, 'population.json'), 'utf-8');
  const evidenceStr = await fs.readFile(path.join(bundleDir, 'evidence-records.jsonl'), 'utf-8');
  const effortStr = await fs.readFile(path.join(bundleDir, 'effort-intervals.jsonl'), 'utf-8');
  const journeyStr = await fs.readFile(path.join(bundleDir, 'journey-events.jsonl'), 'utf-8');

  const manifestParsed = JSON.parse(manifestStr);
  const populationParsed = JSON.parse(populationStr);

  const manifestRes = validateRunManifest(manifestParsed);
  if (!manifestRes.success) throw new Error(`Invalid manifest in bundle: ${manifestRes.error}`);
  const manifest = manifestRes.data;

  const population: MeasurementPopulationManifest = populationParsed;

  const evidenceRecords: MeasurementEvidenceRecord[] = evidenceStr
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const effortIntervals: MeasurementEffortInterval[] = effortStr
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const journeyEvents = journeyStr
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  await fs.mkdir(outputDir, { recursive: true });

  // 18-A1, R18-02: Read outcome specifications from bundle if configured
  const specPath = path.join(bundleDir, 'outcome-specifications.json');
  let outcomeSpecifications: MeasurementOutcomeSpecification[] | undefined;
  const specContent = await fs.readFile(specPath, 'utf-8').catch(() => null);
  if (specContent !== null) {
    const specValidation = validateOutcomeSpecifications(JSON.parse(specContent));
    if (!specValidation.success) throw new Error(specValidation.error);
    outcomeSpecifications = specValidation.data;
  }

  // 18-A1 & M17-02: Generate separate analytical reports per population class
  const distinctClasses: MeasurementPopulationClass[] = [
    ...new Set(population.subjects.map((s) => s.populationClass)),
  ];

  console.log(`[metrics:learning] Detected population classes in bundle: ${distinctClasses.join(', ')}`);

  for (const popClass of distinctClasses) {
    console.log(`[metrics:learning] Computing canonical metrics for population class: ${popClass}...`);
    const metrics = computeLearningMetrics({
      manifest,
      population,
      evidenceRecords,
      effortIntervals,
      journeyEvents,
      targetPopulationClass: popClass,
      outcomeSpecifications,
    });

    const filePrefix = distinctClasses.length > 1 ? popClass.toLowerCase() : '';
    const { reportHash } = await writeReportArtifacts(
      outputDir,
      manifest,
      metrics,
      popClass,
      manifest.createdAt,
      filePrefix,
    );
    console.log(
      `[metrics:learning] Report generated for ${popClass} at ${outputDir} (hash: ${reportHash}, prefix: "${filePrefix}")`,
    );
  }
}

async function main() {
  const command = process.argv[2];
  const outDir = option('out') || path.join(process.cwd(), 'artifacts', 'measurement');

  if (command === 'capture') {
    const manifestPath = option('manifest');
    const populationPath = option('population');
    const outcomesPath = option('outcomes');
    await runCapture(outDir, manifestPath, populationPath, outcomesPath);
  } else if (command === 'report') {
    const bundleDir = option('bundle') || outDir;
    await runReport(bundleDir, outDir);
  } else {
  console.error('Usage: tsx src/scripts/measurement/metrics-learning.ts <capture|report> [--out=DIR] [--manifest=FILE] [--population=FILE] [--outcomes=FILE] [--bundle=DIR]');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[metrics:learning] Fatal error:', err);
  process.exit(1);
});
