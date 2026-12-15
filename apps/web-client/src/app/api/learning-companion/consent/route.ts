import type { NextRequest } from 'next/server';
import { companionAccountConsent, companionRevokeAccountConsent } from '@/lib/server/learning-companion-bff';

export async function POST(request: NextRequest) {
  return companionAccountConsent(request);
}

export async function DELETE(request: NextRequest) {
  return companionRevokeAccountConsent(request);
}
