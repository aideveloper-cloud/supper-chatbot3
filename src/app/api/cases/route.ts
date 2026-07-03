import { NextResponse } from 'next/server';
import { listCases } from '@/lib/crm';
import { env, aiMock, lineMock } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: { ai: aiMock() ? 'mock' : 'live', line: lineMock() ? 'mock' : 'live', threshold: env.threshold },
    cases: listCases(),
  });
}
