import { NextRequest, NextResponse } from 'next/server';
import { onCustomerMessage } from '@/lib/flow/engine';
import { getMessages, getCase } from '@/lib/crm';

export const dynamic = 'force-dynamic';

const MAX_TEXT = 2000;     // จำกัดความยาวข้อความ กัน payload ใหญ่
const MAX_USERID = 200;
// rate limit ง่าย ๆ ในหน่วยความจำ: ต่อ user ไม่เกิน N ครั้ง/หน้าต่างเวลา
const RL_WINDOW_MS = 60_000;
const RL_MAX = 30;
const hits = new Map<string, number[]>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < RL_WINDOW_MS);
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear(); // กันแมพโตเกิน
  return arr.length > RL_MAX;
}

// จำลองลูกค้าส่งข้อความ (ใช้ทดสอบ flow โดยไม่ต้องต่อ LINE จริง)
// POST { userId, text }
export async function POST(req: NextRequest) {
  let body: { userId?: unknown; text?: unknown; images?: unknown } = {};
  try { body = await req.json(); } catch { /* ignore */ }
  const userId = String(body.userId || '').slice(0, MAX_USERID);
  const text = String(body.text || '').slice(0, MAX_TEXT);
  // รูปแบบ data URL → แปลงเป็น {data, mediaType} สำหรับ vision (ทดสอบคำถามมีรูป)
  const imgs = Array.isArray(body.images) ? (body.images as unknown[]).slice(0, 5) : [];
  const incoming = imgs.map((u) => {
    const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(String(u));
    return m ? { mediaType: m[1], data: m[2] } : null;
  }).filter(Boolean) as { data: string; mediaType: string }[];
  if (!userId || (!text && !incoming.length)) return NextResponse.json({ ok: false, error: 'ต้องมี userId และ (text หรือ images)' }, { status: 400 });
  if (rateLimited(userId)) return NextResponse.json({ ok: false, error: 'ส่งถี่เกินไป ลองใหม่ภายหลัง' }, { status: 429 });
  const c = await onCustomerMessage(userId, text, undefined, incoming.length ? incoming : undefined, { suppressDelivery: true });
  return NextResponse.json({ ok: true, case: c, messages: getMessages(c.id) });
}

// ดูสถานะเคสปัจจุบันของ user (debug)
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('caseId');
  if (!id) return NextResponse.json({ ok: false }, { status: 400 });
  return NextResponse.json({ ok: true, case: getCase(id), messages: getMessages(id) });
}
