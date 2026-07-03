import { NextRequest, NextResponse } from 'next/server';
import { verifyLineSignature, fetchLineImage } from '@/lib/line';
import { onCustomerMessage } from '@/lib/flow/engine';
import { isBotActive, startEpoch } from '@/lib/bot-settings-store';
import { ensureFollowupScheduler } from '@/lib/followup';
import { markLineEventOnce } from '@/lib/crm';

export const dynamic = 'force-dynamic';

// เริ่มตัวจับเวลาติดตามอัตโนมัติ (3 วันหลังเสนอราคา) ตอนโหลด route ครั้งแรก
ensureFollowupScheduler();

// LINE Messaging API webhook — ตั้ง URL นี้ใน LINE Developers Console:
//   https://<โดเมนของคุณ>/api/line/webhook
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = req.headers.get('x-line-signature');
  if (!verifyLineSignature(raw, sig)) {
    return NextResponse.json({ ok: false, error: 'ลายเซ็นไม่ถูกต้อง' }, { status: 401 });
  }

  // บอทถูกตั้งให้ "หยุดทำงาน" → รับ webhook ไว้ (ack 200) แต่ไม่ตอบ
  if (!isBotActive()) return NextResponse.json({ ok: true, skipped: 'bot inactive' });

  let body: { events?: Array<Record<string, unknown>> } = {};
  try { body = JSON.parse(raw || '{}'); } catch { /* verify ping ส่ง body ว่าง */ }

  const since = startEpoch(); // ตอบเฉพาะข้อความที่เข้ามาตั้งแต่วันที่ตั้งไว้
  const events = body.events || [];
  for (const ev of events) {
    const receivedAt = Date.now();
    if (ev.type !== 'message') continue;
    if (since && typeof ev.timestamp === 'number' && ev.timestamp < since) continue; // ข้ามข้อความเก่าก่อนวันเริ่ม
    const msg = ev.message as { type?: string; text?: string; id?: string } | undefined;
    const src = ev.source as { type?: string; userId?: string; groupId?: string; roomId?: string } | undefined;
    const conversationId = src?.userId || src?.groupId || src?.roomId;
    if (!conversationId || !msg) {
      console.info('[LINE skipped] missing conversation id or message', { sourceType: src?.type, messageType: msg?.type });
      continue;
    }
    const eventId = String(ev.webhookEventId || msg.id || `${conversationId}:${ev.timestamp || ''}:${msg.type || ''}:${msg.text || ''}`);
    if (!markLineEventOnce(eventId)) {
      console.info('[LINE dedup] skipped duplicate event', { messageType: msg.type });
      continue;
    }
    const replyToken = ev.replyToken as string | undefined;
    try {
      if (msg.type === 'text') {
        await onCustomerMessage(conversationId, msg.text || '', replyToken);
      } else if (msg.type === 'image' && msg.id) {
        // ลูกค้าส่งรูป → ดึงไฟล์จาก LINE แล้วส่งเข้า flow แบบ vision
        const img = await fetchLineImage(msg.id);
        await onCustomerMessage(conversationId, '', replyToken, img ? [img] : undefined);
      }
      const eventAt = typeof ev.timestamp === 'number' ? ev.timestamp : receivedAt;
      console.info('[LINE timing]', {
        messageType: msg.type,
        deliveryDelayMs: Math.max(0, receivedAt - eventAt),
        processingMs: Date.now() - receivedAt,
      });
    } catch (e) {
      console.error('flow error:', e);
    }
  }
  return NextResponse.json({ ok: true });
}

// ให้ LINE verify endpoint ได้
export async function GET() {
  return NextResponse.json({ ok: true, service: 'line-webhook' });
}
