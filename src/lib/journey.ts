import type { CaseRow } from './types';
import { aiMock, env } from './env';
import { askJson } from './claude';

// ───────── Customer Journey (pipeline งานขายของ K Garden) — บอทจัดลูกค้าเข้า stage อัตโนมัติ ─────────
export interface Stage { key: string; label: string; th: string; img: string; desc: string; outcome?: 'win' | 'loss' }
export const STAGES: Stage[] = [
  { key: 'lead', label: 'Lead', th: 'ลูกค้าใหม่', img: '/journey/lead.png', desc: 'เพิ่งทักเข้ามา ยังไม่ระบุความต้องการ' },
  { key: 'get_info', label: 'Get Information', th: 'เก็บข้อมูล', img: '/journey/get_info.png', desc: 'กำลังถาม/เก็บความต้องการ' },
  { key: 'wait_quotation', label: 'Wait for Quotation', th: 'รอใบเสนอราคา', img: '/journey/wait_quotation.png', desc: 'ข้อมูลครบ กำลังจัดทำ/อนุมัติราคา' },
  { key: 'get_quotation', label: 'Get Quotation', th: 'ได้ใบเสนอราคา', img: '/journey/get_quotation.png', desc: 'ส่งใบเสนอราคาให้ลูกค้าแล้ว' },
  { key: 'make_decision', label: 'Make Decision', th: 'กำลังตัดสินใจ', img: '/journey/make_decision.png', desc: 'ลูกค้ากำลังพิจารณา/ขอเวลาคิด' },
  { key: 'get_order', label: 'Get Order', th: 'ได้ออเดอร์', img: '/journey/get_order.png', desc: 'ลูกค้ายืนยันสั่งซื้อ 🎉', outcome: 'win' },
  { key: 'loss_order', label: 'Loss Order', th: 'เสียออเดอร์', img: '/journey/loss_order.png', desc: 'ลูกค้าไม่สั่ง/ปฏิเสธ', outcome: 'loss' },
];
export const stageOf = (key: string) => STAGES.find((s) => s.key === key) || STAGES[0];

const WAIT_STATUS = ['scoring', 'product_gate', 'pricing', 'price_qc', 'drafting', 'await_price_review', 'await_qc_fix', 'await_approval'];
const RE_LOSS = /ไม่เอา|ไม่สนใจ|แพงไป|แพงเกิน|ไว้ก่อน|ไว้โอกาส|ขอผ่าน|เจ้าอื่น|ยังไม่เอา|ไม่ทำแล้ว|ไม่สะดวก/;
const RE_WIN = /ตกลง|ยืนยัน(สั่ง|ออเดอร์|การสั่ง)?|สั่งเลย|เอาเลย|โอนแล้ว|จ่ายแล้ว|รับเลย|จัดมาเลย|เอาตามนี้|ทำเลย/;
const RE_DECIDING = /คิดดู|ขอเวลา|ขอปรึกษา|เดี๋ยวตัดสินใจ|ขอคุยกับ|รอดูก่อน|ขอเวลาคิด|ขอดูก่อน|ปรึกษาก่อน/;

export interface StageResult { stage: string; reason: string }

/** จัด stage ของลูกค้า 1 เคส จากสถานะ flow + สัญญาณคำในข้อความลูกค้า */
export function classifyStage(c: CaseRow, customerText: string): StageResult {
  const t = (customerText || '').toLowerCase();
  const quoted = c.status === 'sent' || c.status === 'await_contact'; // เสนอราคาให้ลูกค้าแล้ว

  // ปลายทาง: ได้/เสีย ออเดอร์ (เช็กสัญญาณชัด ๆ ก่อน)
  if (c.status === 'await_loss_reason') return { stage: 'loss_order', reason: 'ลูกค้าเลือกเจ้าอื่น (รอเหตุผล)' };
  if (c.status === 'rejected' || (quoted && RE_LOSS.test(t))) return { stage: 'loss_order', reason: 'ลูกค้าปฏิเสธ/ไม่สั่ง' };
  if (RE_WIN.test(t)) return { stage: 'get_order', reason: 'ลูกค้ายืนยันสั่งซื้อ' };

  // หลังได้ใบเสนอราคา → กำลังตัดสินใจ
  if (quoted && RE_DECIDING.test(t)) return { stage: 'make_decision', reason: 'ลูกค้าขอเวลาพิจารณา' };
  if (c.status === 'await_contact' || (c.status === 'sent' && c.contact)) return { stage: 'make_decision', reason: 'เสนอราคาแล้ว ลูกค้ากำลังตัดสินใจ' };
  if (c.status === 'sent') return { stage: 'get_quotation', reason: 'ส่งใบเสนอราคาให้แล้ว' };

  // ระหว่างทาง
  if (WAIT_STATUS.includes(c.status)) return { stage: 'wait_quotation', reason: 'กำลังจัดทำ/อนุมัติใบเสนอราคา' };
  if (c.productQuery || c.category || c.intakeStage === 'qualify') return { stage: 'get_info', reason: 'กำลังเก็บข้อมูลความต้องการ' };
  return { stage: 'lead', reason: 'เพิ่งทักเข้ามา' };
}

const KEYS = STAGES.map((s) => s.key);

/** จัด stage ด้วย AI โดยอ่าน "logic ที่แอดมินอัปโหลด" — 1 call จัดได้หลายเคส (live เท่านั้น) */
export async function classifyAllAI(
  cases: { id: string; name: string; status: string; text: string }[],
  logicText: string,
): Promise<Record<string, StageResult>> {
  if (aiMock() || cases.length === 0) return {};
  const sys = `คุณคือผู้ช่วยจัด "stage เส้นทางลูกค้า" ของธุรกิจรั้ว/ประตู K Garden
จัดลูกค้าแต่ละคนเข้า stage เดียวที่ตรงที่สุด โดยใช้คำอธิบาย + เงื่อนไขด้านล่าง (เงื่อนไขจากแอดมินสำคัญกว่ากฎทั่วไป)

=== นิยาม stage (key ที่ใช้ตอบ) ===
${logicText}

กฎ: ตอบเป็น key เท่านั้นจาก [${KEYS.join(', ')}] · ห้ามเดา stage ที่ไม่มีในลิสต์
คืน JSON {"classifications":[{"id":"...","stage":"<key>","reason":"เหตุผลสั้น ๆ ไทย"}]}`;
  const user = `ลูกค้าที่ต้องจัด (id · สถานะ flow · ข้อความล่าสุดของลูกค้า):\n` +
    cases.map((c) => `- id:${c.id} · ชื่อ:${c.name || '-'} · status:${c.status} · พูดว่า: "${(c.text || '').slice(0, 240)}"`).join('\n') +
    `\n\nจัดทุกคนแล้วคืน JSON`;
  try {
    const r = await askJson<{ classifications: { id: string; stage: string; reason: string }[] }>({ model: env.ai1Model, system: sys, user, maxTokens: 1500 });
    const out: Record<string, StageResult> = {};
    for (const c of r.classifications || []) {
      if (KEYS.includes(c.stage)) out[c.id] = { stage: c.stage, reason: c.reason || 'จัดโดย AI' };
    }
    return out;
  } catch {
    return {};
  }
}
