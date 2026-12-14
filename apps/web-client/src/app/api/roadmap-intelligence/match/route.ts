import { NextRequest } from 'next/server';
import type { CareerMatchInput, CareerMatchResult } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const MAX_CAREER_BODY_BYTES = 128 * 1024;

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<CareerMatchInput>(request, MAX_CAREER_BODY_BYTES);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<CareerMatchResult>(request, '/learning/api/roadmap-intelligence/match', 'POST', parsed.data, 30_000);
}
