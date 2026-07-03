import { NextRequest, NextResponse } from 'next/server';
import { getCase, addMessage, logEvent } from '@/lib/crm';
import { linePush } from '@/lib/line';

export const dynamic = 'force-dynamic';

// ตอบลูกค้าเอง (แอดมิน) — ส่งข้อความผ่าน LINE push + บันทึกในเคส
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const c = getCase(params.id);
  if (!c) return NextResponse.json({ ok: false, error: 'ไม่พบเคส' }, { status: 404 });
  let b: { text?: unknown } = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const text = String(b.text || '').slice(0, 2000);
  if (!text.trim()) return NextResponse.json({ ok: false, error: 'ข้อความว่าง' }, { status: 400 });
  addMessage(c.id, 'admin', text);
  logEvent(c.id, 'reply', `แอดมินตอบเอง: "${text.slice(0, 80)}"`, 'admin');
  await linePush(c.lineUserId, text);
  return NextResponse.json({ ok: true });
}
