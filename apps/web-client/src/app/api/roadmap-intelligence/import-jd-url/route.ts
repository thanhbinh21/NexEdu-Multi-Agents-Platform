import { NextRequest } from 'next/server';
import type { CareerSourceText } from '@lms/types';
import { proxyPersonalApi, readPersonalJson, validatePersonalMutation } from '@/lib/server/personal-roadmap-bff';

const MAX_URL_BODY_BYTES = 8 * 1024;

export async function POST(request: NextRequest) {
  const invalid = validatePersonalMutation(request);
  if (invalid) return invalid;
  const parsed = await readPersonalJson<{ url: string }>(request, MAX_URL_BODY_BYTES);
  if ('response' in parsed) return parsed.response;
  return proxyPersonalApi<{ source: CareerSourceText }>(request, '/learning/api/roadmap-intelligence/import-jd-url', 'POST', parsed.data);
}
