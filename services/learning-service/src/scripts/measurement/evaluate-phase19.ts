import fs from 'node:fs/promises';
import path from 'node:path';
import { evaluateEngineeringScenarios, type EngineeringEvaluationInput } from '@lms/types';

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const matrixPath = option('matrix');
  const outPath = option('out');
  if (!matrixPath || !outPath) {
    throw new Error('Usage: tsx src/scripts/measurement/evaluate-phase19.ts --matrix=FILE --out=FILE');
  }

  const matrix = JSON.parse(await fs.readFile(matrixPath, 'utf8')) as EngineeringEvaluationInput;
  const result = evaluateEngineeringScenarios(matrix);
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ status: result.status, total: result.total, passed: result.passed, failed: result.failed, missingArtifacts: result.missingArtifacts, mismatches: result.mismatches }, null, 2));
  if (result.status !== 'PROMOTE_DEV_BASELINE') process.exitCode = 2;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
