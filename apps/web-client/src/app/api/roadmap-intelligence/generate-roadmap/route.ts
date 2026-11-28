import { NextRequest } from 'next/server';
import type { CareerRoadmapGenerationInput, CareerRoadmapGenerationResult } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<CareerRoadmapGenerationInput>(request, 128 * 1024);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<CareerRoadmapGenerationResult>(request, '/learning/api/roadmap-intelligence/generate-roadmap', 'POST', parsed.data, 45_000);
}
