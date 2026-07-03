import { listCases, updateCase, addMessage, logEvent } from './crm';
import { linePush } from './line';
import { shouldSendToCustomer } from './bot-settings-store';

// ───────── ติดตามอัตโนมัติ: 3 วันหลังส่งใบเสนอราคา ทักครั้งเดียว ─────────
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const FOLLOWUP_TEXT = 'สวัสดีครับ พิจารณางานให้ผมหรือยังคับ';

/** หาเคสที่ได้ใบเสนอราคาครบ 3 วันแล้วและยังไม่เคยติดตาม → ทักให้ 1 ครั้ง */
export async function runQuotationFollowups(nowMs = Date.now()): Promise<number> {
  if (!shouldSendToCustomer()) return 0; // ส่งจริงเฉพาะโหมด "ตอบเลย" (live)
  let sent = 0;
  for (const c of listCases()) {
    if (!c.quoteSentAt || c.followupSentAt) continue;                       // ยังไม่เสนอราคา หรือ ติดตามไปแล้ว
    if (c.status === 'rejected' || c.status === 'await_loss_reason') continue; // ปิดเคส/เลือกเจ้าอื่นแล้ว ไม่ต้องตาม
    if (!c.lineUserId) continue;
    const age = nowMs - Date.parse(c.quoteSentAt);
    if (isNaN(age) || age < THREE_DAYS_MS) continue;  // ยังไม่ครบ 3 วัน

    // mark ก่อนส่ง กันส่งซ้ำ — ถ้าส่งพลาดค่อยคืนค่าให้ลองใหม่รอบหน้า
    updateCase(c.id, { followupSentAt: new Date(nowMs).toISOString() });
    try {
      await linePush(c.lineUserId, FOLLOWUP_TEXT);
      addMessage(c.id, 'ai1', FOLLOWUP_TEXT);
      logEvent(c.id, 'followup', 'ติดตามอัตโนมัติ 3 วันหลังเสนอราคา', 'program');
      sent++;
    } catch {
      updateCase(c.id, { followupSentAt: null });
    }
  }
  return sent;
}

/** ตั้งตัวจับเวลาให้กวาดเคสทุก 30 นาที (singleton — กันตั้งซ้ำตอน hot reload) */
export function ensureFollowupScheduler(): void {
  const g = globalThis as unknown as { __kgFollowupTimer?: ReturnType<typeof setInterval> };
  if (g.__kgFollowupTimer) return;
  g.__kgFollowupTimer = setInterval(() => { runQuotationFollowups().catch(() => {}); }, 30 * 60 * 1000);
  // กวาดครั้งแรกหลังบูต 30 วิ
  setTimeout(() => { runQuotationFollowups().catch(() => {}); }, 30_000);
}
