import { NextRequest, NextResponse } from 'next/server';
import { listStageLogic, saveStageLogic } from '@/lib/journey-logic-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true, logic: listStageLogic() });
}

// POST { key, content }
export async function POST(req: NextRequest) {
  let b: { key?: unknown; content?: unknown } = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const key = String(b.key || '');
  if (!key) return NextResponse.json({ ok: false, error: 'ต้องระบุ stage key' }, { status: 400 });
  saveStageLogic(key, String(b.content || ''));
  return NextResponse.json({ ok: true });
}
