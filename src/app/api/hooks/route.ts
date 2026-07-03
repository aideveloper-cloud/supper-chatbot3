import { NextRequest, NextResponse } from 'next/server';
import { getHooks, addHook, removeHook, setHooks } from '@/lib/hooks-store';

export const dynamic = 'force-dynamic';

// จัดการคลังข้อความ HOOK จากหน้าแอดมิน
export async function GET() {
  return NextResponse.json({ ok: true, hooks: getHooks() });
}

// POST { action: 'add'|'remove'|'set', text?, index?, hooks? }
export async function POST(req: NextRequest) {
  const body = await req.json();
  try {
    let hooks: string[];
    if (body.action === 'add') hooks = addHook(String(body.text || ''));
    else if (body.action === 'remove') hooks = removeHook(Number(body.index));
    else if (body.action === 'set') hooks = setHooks(Array.isArray(body.hooks) ? body.hooks : []);
    else return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    return NextResponse.json({ ok: true, hooks });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
