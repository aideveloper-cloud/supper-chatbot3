import { NextRequest, NextResponse } from 'next/server';
import { getPhrasing, setPhrasing, listPhrasing } from '@/lib/phrasing-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const field = sp.get('field');
  if (field) return NextResponse.json({ ok: true, text: getPhrasing(sp.get('category'), field) });
  return NextResponse.json({ ok: true, items: listPhrasing() });
}

// POST { category, field, text }  (text ว่าง = ลบ)
export async function POST(req: NextRequest) {
  let b: { category?: unknown; field?: unknown; text?: unknown } = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const field = String(b.field || '').slice(0, 60);
  if (!field) return NextResponse.json({ ok: false, error: 'ต้องระบุ field' }, { status: 400 });
  setPhrasing(String(b.category || ''), field, String(b.text || ''));
  return NextResponse.json({ ok: true });
}
