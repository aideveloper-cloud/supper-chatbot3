import { aiMock, env } from '../env';
import { askJson, askVisionJson, type VisionImage } from '../claude';
import { getQuoteTemplate } from '../quote-template-store';
import { renderQuote, type QuoteItem } from '../quote-render';
import { rule, ruleBullets } from '../rules';
import { getHooks } from '../hooks-store';
import { catalog, categoryByKey, isPriceableCategory } from '../flow/approved';
import type { CaseRow, MessageRow, PriceResult } from '../types';

const DEFAULT_GREETING = 'สวัสดีค่ะ ร้านรั้วตาข่าย ยินดีให้บริการค่ะ';

function isSimpleGreeting(text: string): boolean {
  const normalized = text.trim().toLowerCase().replace(/[^\p{L}\p{M}]+/gu, '');
  return /^(สวัสดี(ค่ะ|คะ|ครับ|จ้า|จ้ะ|ฮะ)?|หวัดดี(ค่ะ|คะ|ครับ|จ้า|จ้ะ)?|hello|hi)$/.test(normalized);
}

// ───────── AI-1: คุยลูกค้า + ระบุสินค้า + คะแนน lead + ร่างใบเสนอราคา ─────────

export interface Converse {
  reply: string;
  extracted: {
    product_query?: string;
    quantity?: number;
    unit?: string;
    customer_name?: string;
    contact?: string;
    province?: string;
    notes?: string;
  };
  info_complete: boolean;
}

export async function converse(c: CaseRow, history: MessageRow[], text: string): Promise<Converse> {
  if (aiMock()) return mockConverse(c, text);
  const sys = `${rule('ai1-conversation')}\n\n--- กฎระบุสินค้า ---\n${rule('ai1-product-identify')}\n\n` +
    `รายการสินค้า (อ้างอิงเพื่อระบุ): ${JSON.stringify(catalog().products.map((p) => ({ code: p.code, name: p.name, aliases: p.aliases, unit: p.unit })))}`;
  const convo = history.map((m) => `${m.role === 'customer' ? 'ลูกค้า' : 'เรา'}: ${m.text}`).join('\n');
  const known = JSON.stringify({
    product_query: c.productQuery, quantity: c.quantity, unit: c.unit,
    customer_name: c.customerName, contact: c.contact, province: c.province,
  });
  const user = `ข้อมูลที่เก็บได้แล้ว: ${known}\n\nประวัติแชท:\n${convo}\n\nลูกค้าพิมพ์ล่าสุด: "${text}"\n\nตอบลูกค้าและคืน JSON ตามรูปแบบในกฎ`;
  return askJson<Converse>({ model: env.ai1Model, system: sys, user, agentKey: 'intake', sessionKey: c.id });
}

// ── ขั้น HOOK: ทักทาย จับ intent สร้างความรู้สึกดี (ไม่ถามข้อมูล) ──
export async function hook(c: CaseRow, text: string): Promise<{ reply: string }> {
  if (isSimpleGreeting(text)) return { reply: DEFAULT_GREETING };
  if (aiMock()) return mockHook(text);
  const examples = getHooks();
  const sys = `${rule('ai1-hook')}\n\nตัวอย่างข้อความ HOOK ที่อนุมัติให้ใช้ (เลือกสไตล์ใดสไตล์หนึ่งแล้วปรับให้เป็นธรรมชาติ ห้ามถามข้อมูล/ราคา):\n${examples.map((h) => '- ' + h).join('\n')}`;
  const user = `ลูกค้าทักมาว่า: "${text}"\nทักทายอบอุ่น สะท้อนสิ่งที่ลูกค้าสนใจ แล้วชวนบอกหมวดหรือสินค้าที่สนใจ ห้ามอ้างว่ามีปุ่ม คืน JSON {"reply": "..."}`;
  try { return await askJson<{ reply: string }>({ model: env.ai1Model, system: sys, user, maxTokens: 300, agentKey: 'intake', sessionKey: c.id }); }
  catch (e) { console.error('hook AI error → ใช้ mock:', (e as Error).message); return mockHook(text); }
}

// ── ขั้น QUALIFY: เก็บข้อมูลจำเป็นตามหมวด ──
export async function qualify(c: CaseRow, history: MessageRow[], text: string): Promise<Converse> {
  if (aiMock()) return mockQualify(c, text);
  const cat = categoryByKey(c.category);
  const sys = `${rule('ai1-qualify')}\n\nหมวดที่ลูกค้าเลือก: ${cat?.label || c.category}\nกฎฟิลด์บังคับ: ${JSON.stringify(catalog().qualify)}`;
  const convo = history.map((m) => `${m.role === 'customer' ? 'ลูกค้า' : 'เรา'}: ${m.text}`).join('\n');
  const known = JSON.stringify({ quantity: c.quantity, unit: c.unit, customer_name: c.customerName, contact: c.contact, province: c.province });
  const user = `ข้อมูลที่มีแล้ว: ${known}\nประวัติแชท:\n${convo}\nลูกค้าพิมพ์ล่าสุด: "${text}"\nเก็บข้อมูลที่ขาดและคืน JSON ตามรูปแบบในกฎ`;
  return askJson<Converse>({ model: env.ai1Model, system: sys, user, agentKey: 'intake', sessionKey: c.id });
}

// ── เรียบเรียงคำถาม qualify ให้เป็นธรรมชาติ/หลากหลายเหมือนคนตอบ (โหมด live เท่านั้น) ──
export async function naturalize(question: string): Promise<string> {
  if (aiMock() || !env.naturalPhrasing) return question; // mock / ปิดไว้ → ใช้ข้อความเดิม
  try {
    const sys = `คุณคือเซลล์ K Garden (รั้ว/ประตู/ตาข่าย) คุยกับลูกค้าทาง LINE โทนสุภาพ อบอุ่น เป็นกันเอง ลงท้าย "ครับ"
เรียบเรียง "คำถามเดิม" ให้เป็นธรรมชาติเหมือนคนพิมพ์เอง สั้น กระชับ 1 ประโยค
กฎเหล็ก: ห้ามเปลี่ยนความหมาย/สิ่งที่ถาม · ห้ามเพิ่มคำถามอื่น · ห้ามถามข้อมูลเกินจากคำถามเดิม · ไม่ต้องใส่ตัวเลือก/ปุ่ม · ห้ามเติมข้อมูลสินค้าหรือสเปกจากความรู้ภายนอก
คืน JSON {"text":"<คำถามที่เรียบเรียงแล้ว>"} เท่านั้น`;
    const r = await askJson<{ text: string }>({ model: env.ai1Model, system: sys, user: `คำถามเดิม: "${question}"`, maxTokens: 200, agentKey: 'qualifier' });
    return (r.text || '').trim() || question;
  } catch {
    return question; // ผิดพลาด → ใช้ข้อความเดิม (flow ไม่สะดุด)
  }
}

// ── Information Collector: สกัดหลายฟิลด์จากข้อความเดียว (live) — เพื่อ "ไม่ถามซ้ำ" สิ่งที่ลูกค้าให้มาแล้ว ──
export async function collectFields(
  categoryLabel: string,
  fields: { field: string; question: string; options: string[] }[],
  known: Record<string, string>,
  text: string,
): Promise<Record<string, string>> {
  if (aiMock() || !fields.length) return {};
  const sys = `คุณคือผู้ช่วยเซลล์ K Garden ทำหน้าที่ "สกัดข้อมูล (entity extraction)" จากข้อความลูกค้า
หน้าที่: อ่านข้อความล่าสุดของลูกค้า แล้วดึงค่าของ "ฟิลด์ที่ต้องเก็บ" เฉพาะที่ลูกค้าระบุไว้ชัดเจนเท่านั้น
กฎเหล็ก:
- ห้ามเดา ห้ามเติมค่าที่ลูกค้าไม่ได้พูด — ฟิลด์ที่ไม่แน่ใจให้ "ไม่ต้องใส่" ใน JSON (ดีกว่าใส่ผิด)
- ถ้าฟิลด์มี options ให้เลือกค่าที่ตรงกับ options นั้น และคืนข้อความ option แบบตรงตัว
- ฟิลด์ตัวเลข (ความสูง/ความยาว/จำนวน) คืนพร้อมหน่วยตามที่ลูกค้าพูด เช่น "1.5 เมตร", "100 เมตร"
- ดึงได้หลายฟิลด์พร้อมกันจากประโยคเดียว
คืน JSON {"fields": { "<field>": "<value>", ... }} โดยใส่เฉพาะฟิลด์ที่มั่นใจเท่านั้น`;
  const spec = fields.map((f) => ({ field: f.field, ถาม: f.question, options: f.options }));
  const user = `หมวดสินค้า: ${categoryLabel}
ฟิลด์ที่ต้องเก็บ: ${JSON.stringify(spec)}
ข้อมูลที่เก็บได้แล้ว (มีค่าแล้วไม่ต้องดึงซ้ำ): ${JSON.stringify(known)}
ข้อความล่าสุดของลูกค้า: "${text}"
สกัดค่าของฟิลด์ที่ลูกค้าระบุ คืน JSON`;
  try {
    const r = await askJson<{ fields: Record<string, string> }>({ model: env.ai1Model, system: sys, user, maxTokens: 500, agentKey: 'qualifier' });
    return r && r.fields && typeof r.fields === 'object' ? r.fields : {};
  } catch (e) {
    console.error('collectFields AI error → ข้าม:', (e as Error).message);
    return {};
  }
}

export interface Identify { product_code: string | null; match_confidence: number; reason: string }

export async function identifyProduct(c: CaseRow, categoryKey?: string): Promise<Identify> {
  if (aiMock()) return mockIdentify(c.productQuery, categoryKey);
  const deterministic = mockIdentify(c.productQuery, categoryKey || c.category);
  // Default: ใช้ rule-based match ในหมวดที่ลูกค้าเลือก เพื่อไม่ให้ขั้นเสนอราคาช้า
  // productGate ยอมรับที่ >= 0.7 อยู่แล้ว; เปิด AI ได้ด้วย AI_IDENTIFY_MODE=ai หากต้องการ
  if (process.env.AI_IDENTIFY_MODE !== 'ai') return deterministic;
  if (deterministic.product_code && deterministic.match_confidence >= 0.7) return deterministic;
  const cat = categoryByKey(categoryKey || c.category);
  const pool = cat && cat.productCodes.length
    ? catalog().products.filter((p) => cat.productCodes.includes(p.code))
    : catalog().products;
  if (cat && cat.productCodes.length === 0)
    return { product_code: null, match_confidence: 0, reason: `หมวด ${cat.label} ไม่มีสินค้าใน catalog → รอประเมินราคา` };
  const sys = `${rule('ai1-product-identify')}\n\nเลือกจากสินค้าในหมวดนี้เท่านั้น: ${JSON.stringify(pool.map((p) => ({ code: p.code, name: p.name, aliases: p.aliases })))}`;
  const user = `ลูกค้าต้องการ: "${c.productQuery}" จำนวน ${c.quantity} ${c.unit}\nระบุรหัสสินค้าที่ตรงที่สุด คืน JSON`;
  try { return await askJson<Identify>({ model: env.ai1Model, system: sys, user, maxTokens: 400, agentKey: 'quote', sessionKey: c.id }); }
  catch (e) { console.error('identify AI error → mock:', (e as Error).message); return mockIdentify(c.productQuery, categoryKey || c.category); }
}

// ── ขั้น EVALUATION: ตัดสินว่าต้องแตก BOM ไหม ──
export interface Evaluation { needsBom: boolean; reason: string }

export async function evaluateBom(c: CaseRow): Promise<Evaluation> {
  // Default: ใช้ rule-based evaluation เพื่อความเร็วและกัน AI ตัดสินผิด
  // เปิด AI ได้ด้วย AI_EVALUATION_MODE=ai ถ้าต้องการทดลองภายหลัง
  if (aiMock() || process.env.AI_EVALUATION_MODE !== 'ai') return mockEvaluate(c);
  const sys = rule('bom-evaluation');
  const answers = c.answers || '{}';
  const user = `ข้อมูลที่ลูกค้าให้: ${answers}\nสินค้า: ${c.productQuery} (${c.productCode})\nตัดสินตามกฎว่าต้องแตก BOM (needsBom=true) หรือใช้ราคามาตรฐาน (false) คืน JSON {"needsBom":bool,"reason":"..."}`;
  try { return await askJson<Evaluation>({ model: env.ai1Model, system: sys, user, maxTokens: 300, agentKey: 'quote', sessionKey: c.id, timeoutMs: 2500 }); }
  catch (e) { console.error('evaluateBom AI error → mock:', (e as Error).message); return mockEvaluate(c); }
}

function mockEvaluate(c: CaseRow): Evaluation {
  const text = `${c.productQuery} ${c.notes} ${c.answers || ''}`;
  const triggers = ruleBullets('bom-evaluation', 'BOM'); // คำที่บ่งชี้ว่าต้องแตก BOM
  const hit = triggers.find((k) => k && text.includes(k));
  if (hit) return { needsBom: true, reason: `พบลักษณะงานพิเศษ: "${hit}"` };
  return { needsBom: false, reason: 'สินค้ามาตรฐาน — ใช้ราคาในฐานข้อมูล' };
}

export interface Lead { score: number; tier: string; reason: string }

export async function scoreLead(c: CaseRow): Promise<Lead> {
  if (aiMock()) return mockScore(c);
  const sys = rule('ai1-lead-scoring');
  const user = `เคส: ${JSON.stringify({
    product: c.productQuery, code: c.productCode, qty: c.quantity, unit: c.unit,
    name: c.customerName, contact: c.contact, province: c.province, notes: c.notes,
  })}\nให้คะแนน คืน JSON`;
  try { return await askJson<Lead>({ model: env.ai1Model, system: sys, user, maxTokens: 400, agentKey: 'quote', sessionKey: c.id }); }
  catch (e) { console.error('scoreLead AI error → mock:', (e as Error).message); return mockScore(c); }
}

export interface Quote { quote_no: string; line_message: string; full_quotation_md: string; total: number }

/** สร้างข้อความสรุปราคาให้ลูกค้าจาก "แม่แบบใบเสนอราคา" (แก้ได้ที่ /admin/quotation) */
function quoteItemsFromPrice(price: PriceResult): QuoteItem[] {
  if (price.lines && price.lines.length) {
    const items = price.lines.map((l) => ({
      name: l.item === 'ราคามาตรฐาน' ? price.productName : l.item,
      qty: l.qty,
      unit: l.unit,
      price: l.unitCost,
      lineTotal: l.lineCost,
    }));
    if (price.codSurcharge && price.codSurcharge > 0) {
      items.push({
        name: price.deliveryMethod ? `ค่าบริการ${price.deliveryMethod}` : 'ค่าบริการจัดส่ง',
        qty: 1,
        unit: 'รายการ',
        price: price.codSurcharge,
        lineTotal: price.codSurcharge,
      });
    }
    return items;
  }
  const grand = price.grandTotal ?? price.total;
  return [{ name: price.productName, qty: price.orderQty || 1, unit: price.orderUnit || '', price: price.orderQty ? grand / price.orderQty : grand, lineTotal: grand }];
}
export function templateLineMessage(price: PriceResult): string {
  const grand = price.grandTotal ?? price.total;
  if (isNetRollPrice(price)) return netRollCodLineMessage(price);
  if (isSteelmeshPrice(price)) return steelmeshLineMessage(price);
  return renderQuote(getQuoteTemplate(), quoteItemsFromPrice(price), grand);
}

function bahtInt(n: number): string {
  return Math.round(Number(n) || 0).toLocaleString('th-TH');
}

function isNetRollPrice(price: PriceResult): boolean {
  return price.orderUnit === 'ม้วน' && /รั้วตาข่าย/i.test(price.productName || '');
}

function isSteelmeshPrice(price: PriceResult): boolean {
  return price.productCode === 'STEELMESH' || /รั้วตะแกรงเหล็ก/i.test(price.productName || '');
}

function bahtUnit(n: number): string {
  const v = Number(n) || 0;
  return Number.isInteger(v)
    ? v.toLocaleString('th-TH')
    : v.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function steelmeshLineMessage(price: PriceResult): string {
  const grand = price.grandTotal ?? price.total;
  const detailLines = (price.lines || []).map((l) =>
    `${l.item} ${l.qty} ${l.unit} * ${bahtUnit(l.unitCost)} บาท/${l.unit} = ${bahtInt(l.lineCost)} บาท`
  );
  return [
    'เรียนคุณลูกค้าครับ',
    ...detailLines,
    '',
    `รวมยอด ${bahtInt(grand)} บาทครับ`,
    'หากต้องการปรับจำนวนหรือสเปก แจ้งผมได้เลยครับ',
  ].join('\n');
}

function netRollCodLineMessage(price: PriceResult): string {
  if (price.netRollBom?.lines?.length) return netRollBomLineMessage(price);
  const qty = Math.max(1, Number(price.orderQty) || 1);
  const grand = price.grandTotal ?? price.total;
  const perRoll = Math.round(grand / qty);
  const priceLine = qty === 1
    ? `จำนวน ${qty} ม้วน ราคา ${bahtInt(grand)} บาท พร้อมส่งและเก็บเงินปลายทางแล้วครับ`
    : `จำนวน ${qty} ม้วน ราคา ${bahtInt(perRoll)} บาท/ม้วน รวม ${bahtInt(grand)} บาท พร้อมส่งและเก็บเงินปลายทางแล้วครับ`;
  return [
    'เรียนคุณลูกค้าครับ',
    price.productName,
    priceLine,
    '',
    'สนใจรับเลยไหมครับ',
    'หากต้องการปรับจำนวนหรือสเปก แจ้งผมได้เลยครับ',
  ].join('\n');
}

function netRollBomLineMessage(price: PriceResult): string {
  const bom = price.netRollBom!;
  const grand = price.grandTotal ?? price.total;
  const baht = (n: number) => bahtInt(n);
  const one = bom.lines.length === 1 ? bom.lines[0] : null;
  const commonSpec = one
    ? `รั้วตาข่าย ${one.product} สูง ${one.heightCm} ซม. ยาว ${one.widthM} ม. ช่อง ${one.holeSize} ลวด ${one.wireMm} มม.`
    : price.productName;
  const unitPrice = (l: typeof bom.lines[number]) => bom.cod ? l.codPrice : l.listPrice;
  const lineTotal = (l: typeof bom.lines[number]) => bom.cod ? l.codTotal : l.listTotal;
  const priceSuffix = bom.cod ? 'พร้อมส่งและเก็บเงินปลายทางแล้วครับ' : 'เป็นราคาหน้าร้าน ไม่รวมจัดส่งครับ';

  const lines = ['เรียนคุณลูกค้าครับ', commonSpec];
  if (bom.requestedLengthM) {
    lines.push(`พื้นที่รวม ${bom.requestedLengthM.toLocaleString('th-TH')} เมตร ใช้ทั้งหมด ${bom.totalRolls} ม้วนตามใบคำนวณครับ`);
  }

  if (one) {
    if (one.qty === 1) {
      lines.push(`จำนวน ${one.qty} ม้วน ราคา ${baht(grand)} บาท ${priceSuffix}`);
    } else {
      lines.push(`จำนวน ${one.qty} ม้วน ราคา ${baht(unitPrice(one))} บาท/ม้วน รวม ${baht(grand)} บาท ${priceSuffix}`);
    }
  } else {
    for (const l of bom.lines) {
      lines.push(`- ม้วน ${l.widthM} ม. จำนวน ${l.qty} ม้วน × ${baht(unitPrice(l))} บาท = ${baht(lineTotal(l))} บาท`);
    }
    lines.push(`รวม ${baht(grand)} บาท ${priceSuffix}`);
  }

  lines.push('', 'สนใจรับเลยไหมครับ', 'หากต้องการปรับจำนวนหรือสเปก แจ้งผมได้เลยครับ');
  return lines.join('\n');
}

export async function draftQuotation(c: CaseRow, price: PriceResult, quoteNo: string): Promise<Quote> {
  // Default: สร้างใบเสนอราคาแบบ deterministic จากผล Price Checker ทันที
  // เหมาะกับ LINE chatbot เพราะเร็วกว่าและกัน AI แต่งยอด/เงื่อนไขเอง
  if (aiMock() || process.env.AI_QUOTATION_MODE !== 'ai') return mockQuote(c, price, quoteNo);
  const sys = rule('ai1-quotation');
  const user = `ลูกค้า: ${c.customerName} (${c.contact})\nผลคิดราคาจากโปรแกรม (ใช้ตัวเลขนี้เท่านั้น): ${JSON.stringify(price)}\nเลขที่ใบเสนอราคา: ${quoteNo}\nร่างใบเสนอราคา คืน JSON`;
  let q: Quote;
  try { q = await askJson<Quote>({ model: env.ai1Model, system: sys, user, maxTokens: 2000, agentKey: 'quote', sessionKey: c.id, timeoutMs: 5000 }); }
  catch (e) { console.error('draftQuotation AI error → mock:', (e as Error).message); return mockQuote(c, price, quoteNo); }
  // ข้อความสรุปที่ส่งหาลูกค้าใช้แม่แบบที่ตั้งไว้ (คงรูปแบบตามที่กำหนด) — เอกสารเต็มยังมาจาก AI
  return { ...q, quote_no: quoteNo, line_message: templateLineMessage(price), total: price.grandTotal ?? price.total };
}

// ── RAG: ตอบคำถามจากฐานความรู้เท่านั้น (ห้ามเดา) ──
export interface RagAnswer { can_answer: boolean; answer: string }
export async function answerWithRag(question: string, context: string): Promise<RagAnswer> {
  const sys = `คุณคือที่ปรึกษาสินค้าของ K Garden (สินค้ารั้ว/ประตู/ตาข่าย) โทนสุภาพ ลงท้าย "ครับ"

กฎเหล็ก (ห้ามฝ่าฝืน):
1. ตอบโดยอ้างอิงจาก "ฐานความรู้" ที่ให้ด้านล่างเท่านั้น — ห้ามใช้ความรู้ภายนอก ห้ามเดา ห้ามแต่งราคา/ตัวเลข/นโยบาย/ระยะเวลาเอง
2. ถ้าลูกค้าแค่บอกความสนใจ เช่น "สนใจรั้วตาข่ายครับ" ให้ตอบแนะนำสินค้า/การใช้งานจากบริบทก่อน อย่าตอบเป็นฟอร์มถามสเปกทันที
3. ถ้าฐานความรู้ไม่มีข้อมูลเพียงพอจะตอบได้อย่างมั่นใจ → ตั้ง can_answer=false และปล่อย answer เป็นค่าว่าง (ระบบจะส่งให้ทีมงานตอบเอง อย่าพยายามตอบเอง)
4. ถ้ามีข้อมูลพอ → เรียบเรียงตอบกระชับ เป็นธรรมชาติ และตั้ง can_answer=true
5. ห้ามตอบแบบกว้าง ๆ ลอย ๆ เพื่อเลี่ยงกฎ — ไม่รู้คือ can_answer=false
6. แหล่งข้อมูลที่อนุญาตมีเฉพาะ context นี้และข้อมูลโปรเจกต์ที่ระบบแนบมา เช่น data/knowledge.json, data/categories.json, data/approved-products.json, knowledge/*, pricelists/*, price-rules/*, bom/*, rules/*
7. ห้ามยกตัวอย่างชนิดสินค้า ชื่อสินค้า สเปก การใช้งาน ราคา หรือ policy ที่ไม่ได้ปรากฏในฐานความรู้นี้ แม้เป็นความรู้ทั่วไปของตลาด
8. ถ้าจะยกตัวอย่าง ต้องยกจากรายการใน context เท่านั้น

คืน JSON {"can_answer": boolean, "answer": "..."} เท่านั้น`;
  const user = `===== ฐานความรู้ =====\n${context || '(ยังไม่มีข้อมูลในฐานความรู้)'}\n===== จบฐานความรู้ =====\n\nข้อความ/คำถามลูกค้า: "${question}"\n\nตัดสินตามกฎแล้วคืน JSON`;
  return askJson<RagAnswer>({ model: env.ai1Model, system: sys, user, maxTokens: 800, agentKey: 'advisor', timeoutMs: 2500 });
}

// ── RAG + Vision: ลูกค้าส่งรูปมาถาม → Claude ดูรูป + อ่านฐานความรู้ แล้วตอบ (ห้ามเดา) ──
export async function answerWithRagVision(question: string, context: string, images: VisionImage[]): Promise<RagAnswer> {
  const sys = `คุณคือผู้ช่วยตอบคำถามลูกค้าของ K Garden (รั้ว/ประตู/ตาข่าย) โทนสุภาพ ลงท้าย "ครับ"
ลูกค้าส่ง "รูปภาพ" มาเพื่อช่วยอธิบายคำถาม

กฎเหล็ก (ห้ามฝ่าฝืน):
1. อธิบาย/ตอบโดยอ้างอิงจาก "ฐานความรู้" ที่ให้เท่านั้น — ใช้รูปเพื่อ "เข้าใจว่าลูกค้าถามถึงอะไร" ได้ แต่ห้ามเดาสเปก/รุ่น/ราคา/นโยบายที่ไม่มีในฐานความรู้
2. ถ้าฐานความรู้ไม่มีข้อมูลตรงกับสิ่งในรูป/คำถามมากพอ → can_answer=false, answer ว่าง (ส่งให้ทีมงานดูรูปเอง)
3. มีข้อมูลพอ → ตอบกระชับ เป็นธรรมชาติ can_answer=true
4. ห้ามใช้ความรู้ภายนอกหรือเดาจากรูปเพื่อระบุรุ่น/สเปกที่ไม่มีในข้อมูลโปรเจกต์

คืน JSON {"can_answer": boolean, "answer": "..."} เท่านั้น`;
  const user = `===== ฐานความรู้ =====\n${context || '(ยังไม่มีข้อมูลในฐานความรู้)'}\n===== จบฐานความรู้ =====\n\nข้อความจากลูกค้า (ถ้ามี): "${question || '(ส่งมาแต่รูป)'}"\n\nดูรูปประกอบ แล้วตัดสินตามกฎ คืน JSON`;
  return askVisionJson<RagAnswer>({ model: env.ai1Model, system: sys, user, images, maxTokens: 800 });
}

// ═══════════════ MOCK (ทำงานได้โดยไม่ต้องมี API key) ═══════════════

function extract(text: string) {
  const out: Converse['extracted'] = {};
  // ตัด "สูง X เมตร" (ความสูง) ออกก่อน เพื่อไม่ให้สับสนกับจำนวนเมตรที่ต้องการ
  const cleaned = text.replace(/สูง\s*\d+(?:\.\d+)?\s*(?:เมตร|ม\.?|ม)/g, ' ');
  const qty = cleaned.match(/(\d+(?:\.\d+)?)\s*(เมตร|ม\.|ม|ชิ้น|อัน|ตัว|แผง|ต้น|งาน|ชุด|ม้วน|หลัง|จุด)/);
  if (qty) {
    out.quantity = Number(qty[1]);
    out.unit = /ชิ้น|อัน|ตัว/.test(qty[2]) ? 'ชิ้น'
      : qty[2].startsWith('เมตร') || qty[2] === 'ม' || qty[2] === 'ม.' ? 'เมตร'
      : qty[2];
  }
  const phone = text.match(/0\d[\d\- ]{7,}/);
  if (phone) out.contact = phone[0].replace(/[^\d]/g, '');
  const name = text.match(/(?:ชื่อ|ผม|ดิฉัน|ฉัน|คุณ)\s*([ก-๙a-zA-Z]{2,20})/);
  if (name) out.customer_name = name[1];
  const prov = text.match(/(?:จังหวัด|จ\.|อยู่|ที่)\s*([ก-๙]{2,20})/);
  if (prov) out.province = prov[1];
  // จับสินค้าจาก aliases/ชื่อ
  for (const p of catalog().products) {
    const hit = [p.name, ...p.aliases].some((a) => text.includes(a) || a.split(' ').some((w) => w.length > 2 && text.includes(w)));
    if (hit) { out.product_query = text; break; }
  }
  if (!out.product_query && /รั้ว|ตาข่าย|chain|เสา|peb|โกดัง|พัน/i.test(text)) out.product_query = text;
  return out;
}

function mockConverse(c: CaseRow, text: string): Converse {
  const ex = extract(text);
  // เก็บคำอธิบายสินค้า "ครั้งแรก" ที่ลูกค้าบอก ไม่ให้ข้อความถัดไป (จำนวน/เบอร์) มาเขียนทับ
  const productQuery = c.productQuery || ex.product_query;
  const quantity = ex.quantity ?? c.quantity;
  const name = ex.customer_name || c.customerName;
  const contact = ex.contact || c.contact;
  const unit = ex.unit || c.unit || 'เมตร';

  let reply: string;
  if (!productQuery) reply = DEFAULT_GREETING;
  else if (!quantity) reply = `รับเป็น "${productQuery.slice(0, 30)}" ใช่ไหมครับ ขอทราบจำนวนประมาณกี่${unit}ครับ ผมจะประเมินราคาให้ครับ`;
  else if (!name && !contact) reply = 'ได้ครับ รบกวนฝากชื่อและเบอร์ติดต่อกลับไว้ได้เลยครับ เดี๋ยวทีมงานช่วยยืนยันรายละเอียดให้ครับ';
  else reply = 'ขอบคุณครับ ได้รับข้อมูลครบแล้ว ผมจะสรุปราคาเบื้องต้นให้ครับ';

  const info_complete = !!productQuery && quantity > 0 && (!!name || !!contact);
  return {
    reply,
    extracted: { product_query: productQuery, quantity, unit, customer_name: name, contact, province: ex.province || c.province },
    info_complete,
  };
}

function mockHook(text: string): { reply: string } {
  // ใช้คลัง HOOK ที่จัดการผ่านหน้าแอดมิน (data/hooks.json) — หยิบสลับตามความยาวข้อความ
  const ex = getHooks();
  if (ex.length) return { reply: ex[text.length % ex.length] };
  return { reply: DEFAULT_GREETING };
}

function mockQualify(c: CaseRow, text: string): Converse {
  const ex = extract(text);
  const quantity = ex.quantity ?? c.quantity;
  const name = ex.customer_name || c.customerName;
  const contact = ex.contact || c.contact;
  const unit = ex.unit || c.unit || (c.category === 'accessory' ? 'ชิ้น' : 'เมตร');
  // สะสมข้อความไว้ให้ขั้นระบุสินค้าใช้ (เช่น ความสูง 2 ม.)
  const productQuery = ((c.productQuery || '') + ' ' + text).trim();
  const priceable = isPriceableCategory(c.category);
  const haveContact = !!name || !!contact;
  const haveQty = quantity > 0;
  const info_complete = haveContact && (priceable ? haveQty : true);

  const cat = categoryByKey(c.category);
  let reply: string;
  if (priceable && !haveQty) reply = `รับเป็นหมวด${cat ? '“' + cat.label + '”' : ''}นะครับ ขอทราบจำนวนประมาณกี่${unit}ครับ ผมจะประเมินราคาให้ครับ`;
  else if (!haveContact) reply = priceable
    ? 'ได้ครับ รบกวนฝากชื่อและเบอร์ติดต่อกลับไว้ได้เลยครับ เดี๋ยวทีมงานช่วยยืนยันรายละเอียดให้ครับ'
    : 'ได้ครับ รบกวนฝากชื่อและเบอร์ติดต่อกลับไว้ได้เลยครับ เดี๋ยวทีมงานติดต่อกลับเพื่อประเมินราคาให้ครับ';
  else reply = 'ขอบคุณครับ ได้รับข้อมูลครบแล้ว ผมจะดำเนินการต่อให้ครับ';

  return {
    reply,
    extracted: { product_query: productQuery, quantity, unit, customer_name: name, contact, province: ex.province || c.province },
    info_complete,
  };
}

function mockIdentify(query: string, categoryKey?: string): Identify {
  const cat = categoryByKey(categoryKey || '');
  if (cat && cat.productCodes.length === 0)
    return { product_code: null, match_confidence: 0, reason: `หมวด ${cat.label} ไม่มีสินค้าใน catalog → รอประเมินราคา` };
  const pool = cat && cat.productCodes.length
    ? catalog().products.filter((p) => cat.productCodes.includes(p.code))
    : catalog().products;

  let best: { code: string; score: number } | null = null;
  for (const p of pool) {
    let score = 0;
    for (const a of [p.name, ...p.aliases]) {
      if (query.includes(a)) score = Math.max(score, 0.95);
      else { const words = a.split(' ').filter((w) => w.length > 2); const hit = words.filter((w) => query.includes(w)).length; if (words.length) score = Math.max(score, (hit / words.length) * 0.85); }
    }
    if (p.code.endsWith('200') && /\b2(\.0)?\s*(เมตร|ม)/.test(query)) score += 0.1;
    if (p.code.endsWith('150') && /1\.5\s*(เมตร|ม)/.test(query)) score += 0.1;
    if (!best || score > best.score) best = { code: p.code, score: Math.min(score, 1) };
  }
  // ลูกค้าเลือกหมวดมาแล้ว = มั่นใจในหมวดสูง แม้ข้อความระบุรุ่นไม่ชัด ก็ให้เดินต่อได้
  if (cat && best && best.score < 0.7) best = { code: best.code, score: 0.75 };
  if (!best || best.score < 0.3) return { product_code: null, match_confidence: best?.score ?? 0, reason: 'ไม่ตรงรายการสินค้า' };
  return { product_code: best.code, match_confidence: Math.round(best.score * 100) / 100, reason: 'จับคู่ในหมวดที่เลือก (mock)' };
}

function mockScore(c: CaseRow): Lead {
  let s = 0;
  if (c.productCode) s += 25; else if (c.productQuery) s += 12;
  const value = (c.quantity || 0) * (c.unit === 'ชิ้น' ? 70 : 300);
  s += Math.min(25, Math.round(value / 4000));
  if (c.contact) s += 15; if (c.customerName) s += 5;
  if (c.quantity > 0) s += 10;
  if (/ด่วน|รีบ|สัปดาห์นี้|วันนี้/.test(c.notes + c.productQuery)) s += 10;
  s = Math.min(100, s);
  const tier = s >= 80 ? 'hot' : s >= 50 ? 'warm' : 'cold';
  return { score: s, tier, reason: `mock: ระบุสินค้า=${!!c.productCode}, จำนวน=${c.quantity}, มูลค่าประเมิน≈${value}` };
}

function mockQuote(c: CaseRow, price: PriceResult, quoteNo: string): Quote {
  const baht = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows = price.lines.map((l) => `| ${l.item} | ${l.qty} ${l.unit} | ${baht(l.unitCost)} | ${baht(l.lineCost)} |`).join('\n');
  const grand = price.grandTotal ?? price.total;
  const codLine = price.codSurcharge ? `\n- ค่าบริการเก็บเงินปลายทาง: ${baht(price.codSurcharge)} บาท` : '';
  const full = `# ใบเสนอราคา ${quoteNo}
**บริษัท:** [ยืนยันข้อมูล]  |  **วันที่:** ${new Date().toLocaleDateString('th-TH')}

**ลูกค้า:** ${c.customerName || '-'}  |  **ติดต่อ:** ${c.contact || '-'}

## รายการ: ${price.productName}
จำนวน ${price.orderQty} ${price.orderUnit}

| รายการ (BOM) | จำนวน | ราคา/หน่วย | รวม |
|---|---|---|---|
${rows}

${price.vat > 0 ? `- ราคาก่อน VAT: ${baht(price.beforeVat)} บาท\n- VAT ${price.vatPct}%: ${baht(price.vat)} บาท\n` : ''}${codLine ? codLine.slice(1) + '\n' : ''}- วิธีรับสินค้า: ${price.deliveryMethod || '-'}
- **ยอดสุทธิ: ${baht(grand)} บาท${price.vat > 0 ? ' (รวม VAT)' : ' (ยังไม่รวม VAT)'}**

เงื่อนไข: ยืนราคา [ยืนยันข้อมูล] วัน · ชำระเงิน [ยืนยันข้อมูล]`;

  const line = templateLineMessage(price); // ใช้แม่แบบจาก /admin/quotation
  return { quote_no: quoteNo, line_message: line, full_quotation_md: full, total: grand };
}
