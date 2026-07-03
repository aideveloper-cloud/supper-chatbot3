import crypto from 'crypto';
import { env, lineMock } from './env';

// ───────── LINE Messaging API client (+ mock) ─────────

/** ตรวจลายเซ็น webhook ของ LINE (x-line-signature) */
export function verifyLineSignature(body: string, signature: string | null): boolean {
  if (lineMock()) return true; // โหมดทดสอบ ไม่ตรวจ
  if (!signature || !env.lineSecret) return false;
  const hash = crypto
    .createHmac('sha256', env.lineSecret)
    .update(body)
    .digest('base64');
  return hash === signature;
}

// สร้าง text message สำหรับ LINE โดยไม่แนบ quick reply buttons
function textMessage(text: string) {
  return { type: 'text', text };
}

// แปลงลิงก์รูป: รูปที่อัปโหลด (/uploads/..) → เติมโดเมนสาธารณะให้เป็น absolute เพื่อให้ LINE ดึงได้
function absUrl(u: string): string {
  if (/^https?:\/\//.test(u)) return u;
  if (u.startsWith('/') && env.appBaseUrl) return env.appBaseUrl + u;
  return u; // relative + ไม่มี APP_BASE_URL → ส่ง LINE ไม่ได้ (จะถูกกรองออก)
}

// ชุดข้อความ: รูป (ถ้ามี) ตามด้วยข้อความ (LINE ส่งได้ทีละหลายข้อความ)
function buildMessages(text: string, choices?: string[], images?: string[]) {
  const imgs = (images || []).map(absUrl).filter((u) => /^https?:\/\//.test(u)).slice(0, 4)
    .map((u) => ({ type: 'image', originalContentUrl: u, previewImageUrl: u }));
  return [...imgs, textMessage(text)];
}

/** ดึงไฟล์รูปที่ลูกค้าส่งมาทาง LINE (สำหรับ vision) → base64 + media type */
export async function fetchLineImage(messageId: string): Promise<{ data: string; mediaType: string } | null> {
  if (lineMock()) return null; // mock: ไม่มีรูปจริงให้ดึง
  try {
    const res = await fetch(`https://api-data.line.me/v2/bot/message/${messageId}/content`, {
      headers: { Authorization: `Bearer ${env.lineToken}` },
    });
    if (!res.ok) return null;
    const mediaType = res.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await res.arrayBuffer());
    return { data: buf.toString('base64'), mediaType };
  } catch {
    return null;
  }
}

/** ตอบกลับด้วย reply token (ใช้ตอนรับ webhook) — แนบปุ่ม/รูปได้ */
export async function lineReply(replyToken: string, text: string, choices?: string[], images?: string[]): Promise<boolean> {
  if (lineMock()) {
    console.log('[LINE mock] reply:', text.slice(0, 100), choices ? '[ปุ่ม]' : '', images?.length ? `[รูป ${images.length}]` : '');
    return true;
  }
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.lineToken}` },
      body: JSON.stringify({ replyToken, messages: buildMessages(text, choices, images) }),
    });
    if (res.ok) return true;
    console.error('[LINE reply error]', res.status, (await res.text()).slice(0, 500));
    return false;
  } catch (e) {
    console.error('[LINE reply exception]', (e as Error).message);
    return false;
  }
}

/** push หาลูกค้าด้วย userId — แนบปุ่ม/รูปได้ */
export async function linePush(userId: string, text: string, choices?: string[], images?: string[]): Promise<boolean> {
  if (lineMock()) {
    console.log('[LINE mock] push →', userId, ':', text.slice(0, 100), choices ? '[ปุ่ม]' : '', images?.length ? `[รูป ${images.length}]` : '');
    return true;
  }
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.lineToken}` },
      body: JSON.stringify({ to: userId, messages: buildMessages(text, choices, images) }),
    });
    if (res.ok) return true;
    console.error('[LINE push error]', res.status, (await res.text()).slice(0, 500));
    return false;
  } catch (e) {
    console.error('[LINE push exception]', (e as Error).message);
    return false;
  }
}
