import { NextRequest } from 'next/server';
import type { CareerAnalysisInput, CareerAnalysisResult } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const MAX_CAREER_BODY_BYTES = 128 * 1024;

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<CareerAnalysisInput>(request, MAX_CAREER_BODY_BYTES);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<CareerAnalysisResult>(request, '/learning/api/roadmap-intelligence/analyze', 'POST', parsed.data, 45_000);
}
