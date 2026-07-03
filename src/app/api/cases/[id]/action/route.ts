import { NextRequest, NextResponse } from 'next/server';
import { humanAction, type HumanAction } from '@/lib/flow/engine';

export const dynamic = 'force-dynamic';

// คนกดปุ่มใน admin dashboard → เดินงานต่อ
// POST { type, total?, note? , who? }
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const who = body.who || 'admin';
  try {
    const c = await humanAction(params.id, body as HumanAction, who);
    return NextResponse.json({ ok: true, case: c });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
