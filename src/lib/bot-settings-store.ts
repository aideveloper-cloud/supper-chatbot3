import fs from 'fs';
import path from 'path';

// ───────── ตั้งค่าการทำงานของบอท (เปิด/ปิด + วันที่เริ่มตอบ) ─────────
const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'bot-settings.json');

export type BotMode = 'live' | 'learn' | 'off';
// live = ตอบลูกค้าจริง · learn = คิดคำตอบ+บันทึกในระบบ แต่ไม่ส่งให้ลูกค้า (เทรน/ตรวจก่อน) · off = หยุดตอบ
export interface BotSettings {
  mode: BotMode;
  startDate: string | null; // 'YYYY-MM-DD' — ตอบเฉพาะข้อความที่เข้ามาตั้งแต่วันนี้ (null = ตอบทุกข้อความ)
  replyDelaySec: number;  // เวลาตอบขั้นต่ำ (วินาที) — หน่วงให้ครบเวลานี้ก่อนตอบ (0 = ตอบทันที)
}
const DEFAULTS: BotSettings = { mode: 'live', startDate: null, replyDelaySec: 0 };
const MODES: BotMode[] = ['live', 'learn', 'off'];

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }

export function getBotSettings(): BotSettings {
  ensure();
  try {
    const s = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Partial<BotSettings> & { active?: boolean };
    const mode: BotMode = MODES.includes(s.mode as BotMode) ? (s.mode as BotMode) : (s.active === false ? 'off' : 'live'); // รองรับไฟล์เก่า (active)
    return { mode, startDate: s.startDate || null, replyDelaySec: Math.max(0, Number(s.replyDelaySec) || 0) };
  } catch { return { ...DEFAULTS }; }
}

export function setBotSettings(patch: Partial<BotSettings>): BotSettings {
  ensure();
  const cur = getBotSettings();
  const next: BotSettings = {
    mode: patch.mode && MODES.includes(patch.mode) ? patch.mode : cur.mode,
    startDate: patch.startDate !== undefined ? (patch.startDate || null) : cur.startDate,
    replyDelaySec: patch.replyDelaySec !== undefined ? Math.max(0, Math.min(60, Number(patch.replyDelaySec) || 0)) : cur.replyDelaySec,
  };
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

/** บอทประมวลผล (live หรือ learn) ไหม — off = ไม่ทำอะไร */
export function isBotActive(): boolean { return getBotSettings().mode !== 'off'; }
/** ส่งคำตอบให้ลูกค้าจริงไหม (เฉพาะ live) */
export function shouldSendToCustomer(): boolean { return getBotSettings().mode === 'live'; }

/** ms epoch ของวันเริ่มตอบ (เที่ยงคืนตามเวลาเครื่อง) — 0 ถ้าไม่ได้ตั้ง */
export function startEpoch(): number {
  const d = getBotSettings().startDate;
  if (!d) return 0;
  const t = new Date(d + 'T00:00:00').getTime();
  return isNaN(t) ? 0 : t;
}
