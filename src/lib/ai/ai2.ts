import { aiMock, env } from '../env';
import { askJson } from '../claude';
import { rule } from '../rules';
import { qcConfig, checkerConfig, getPriceRule } from '../price-rules-store';
import type { PriceResult } from '../types';

// ───────── AI-2: ตรวจใบเสนอราคา (QC) ─────────

export interface Qc { pass: boolean; issues: string[]; severity: 'none' | 'minor' | 'major' }

// ── Price QC Agent: ตรวจ "ราคา" ก่อนสร้างใบเสนอราคา (เกณฑ์ต่อหมวดจากไฟล์ที่อัปโหลด) ──
export async function priceQc(price: PriceResult, catKey = ''): Promise<Qc> {
  const deterministic = mockPriceQc(price, catKey);
  // งานตรวจราคาเป็นคณิตศาสตร์/เกณฑ์ธุรกิจเป็นหลัก ใช้โปรแกรมตรวจเสมอเพื่อลด hallucination และ latency
  if (aiMock() || process.env.AI2_QC_MODE !== 'ai') return deterministic;
  if (!deterministic.pass) return deterministic;
  const catRule = getPriceRule('qc', catKey);
  const sys = `${rule('ai2-qc-check')}\n\nรอบนี้ตรวจเฉพาะ "ความถูกต้องและความสมเหตุสมผลของราคา" (ยังไม่มีเอกสาร)${catRule ? '\n\nเกณฑ์เฉพาะหมวดนี้:\n' + catRule : ''}`;
  const user = `ผลคิดราคาจากโปรแกรม: ${JSON.stringify(price)}\nตรวจตามเกณฑ์ คืน JSON {"pass":bool,"issues":[...],"severity":"none|minor|major"}`;
  return askJson<Qc>({ model: env.ai2Model, system: sys, user, maxTokens: 500, agentKey: 'qc' });
}

function mockPriceQc(price: PriceResult, catKey: string): Qc {
  const issues: string[] = [];
  const grand = price.grandTotal ?? price.total;
  const tol = Math.max(0.5, checkerConfig(catKey).roundTo || 0); // เผื่อการปัดเศษของ Price Checker
  // ── ตรวจพื้นฐาน (ทุกหมวด) ──
  if (price.total <= 0) issues.push('ราคาสินค้าต้องมากกว่า 0');
  if (Math.abs((price.beforeVat + price.vat) - price.total) > 0.5) issues.push('ก่อน VAT + VAT ไม่เท่าราคาสินค้า');
  if (Math.abs((price.total + (price.codSurcharge || 0)) - grand) > tol) issues.push('ราคาสินค้า + ค่าจัดส่ง ไม่เท่ายอดสุทธิ');
  if (price.marginPct < 0) issues.push('กำไรติดลบ');
  if (price.lines.some((l) => l.unitCost < 0 || l.lineCost < 0)) issues.push('มีต้นทุนติดลบในรายการ BOM');
  // ── เกณฑ์เฉพาะหมวด (จากไฟล์ที่อัปโหลด) ──
  const q = qcConfig(catKey);
  const effUnit = price.orderQty > 0 ? Math.round(price.beforeVat / price.orderQty) : 0;
  if (price.marginPct > 0 && q.marginMin != null && price.marginPct < q.marginMin) issues.push(`กำไร ${price.marginPct}% ต่ำกว่าขั้นต่ำ ${q.marginMin}%`);
  if (price.marginPct > 0 && q.marginMax != null && price.marginPct > q.marginMax) issues.push(`กำไร ${price.marginPct}% เกินสูงสุด ${q.marginMax}%`);
  if (q.maxUnit && effUnit > q.maxUnit) issues.push(`ราคาต่อหน่วย ${effUnit} เกินเพดาน ${q.maxUnit}`);
  if (q.minGrand && grand < q.minGrand) issues.push(`ยอดสุทธิ ${grand} ต่ำกว่าขั้นต่ำ ${q.minGrand}`);
  if (q.maxGrand && grand > q.maxGrand) issues.push(`ยอดสุทธิ ${grand} เกินเพดาน ${q.maxGrand}`);
  const major = issues.length > 0;
  return { pass: !major, issues, severity: major ? 'major' : 'none' };
}

export async function qcCheck(quoteMd: string, price: PriceResult, displayedTotal: number): Promise<Qc> {
  const deterministic = mockQc(price, displayedTotal);
  if (aiMock() || process.env.AI2_QC_MODE !== 'ai') return deterministic;
  if (!deterministic.pass) return deterministic;
  const sys = rule('ai2-qc-check');
  const user = `ยอดที่โปรแกรมคำนวณ (ความจริง): ${JSON.stringify(price)}\nยอดที่แสดงในใบเสนอราคา: ${displayedTotal}\n\nใบเสนอราคา:\n${quoteMd}\n\nตรวจตามเช็คลิสต์ คืน JSON`;
  return askJson<Qc>({ model: env.ai2Model, system: sys, user, maxTokens: 600, agentKey: 'qc' });
}

function mockQc(price: PriceResult, displayedTotal: number): Qc {
  const issues: string[] = [];
  const grand = price.grandTotal ?? price.total;
  // ตรวจยอดสุทธิที่แสดง = สินค้า + ค่าจัดส่ง (กัน AI-1 กุราคา)
  if (Math.abs(displayedTotal - grand) > 0.5)
    issues.push(`ยอดในใบเสนอราคา (${displayedTotal}) ไม่ตรงกับที่คำนวณ (${grand})`);
  // ตรวจคณิตศาสตร์ราคาสินค้า: ก่อน VAT + VAT = ราคาสินค้า
  const recompute = Math.round((price.beforeVat + price.vat) * 100) / 100;
  if (Math.abs(recompute - price.total) > 0.5)
    issues.push('ผลรวมก่อน VAT + VAT ไม่เท่าราคาสินค้า');
  // ตรวจยอดรวม: ราคาสินค้า + ค่าบริการ = ยอดสุทธิ
  if (Math.abs(price.total + (price.codSurcharge || 0) - grand) > 0.5)
    issues.push('ราคาสินค้า + ค่าบริการจัดส่ง ไม่เท่ายอดสุทธิ');
  const major = issues.length > 0;
  return { pass: !major, issues, severity: major ? 'major' : 'none' };
}
