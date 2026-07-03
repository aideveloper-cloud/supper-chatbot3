import fs from 'fs';
import path from 'path';
import type { Catalog, Product, Category } from '../types';
import { getCategories } from '../categories-store';
import { fuzzyIncludes, normalizeCompactText, textIncludes } from '../text-match';

// ───────── โหลดแคตตาล็อก + เช็ครายการอนุมัติ (โปรแกรมล้วน) ─────────

let _cat: Catalog | null = null;
export function catalog(): Catalog {
  if (_cat) return _cat;
  const file = path.join(process.cwd(), 'data', 'approved-products.json');
  _cat = JSON.parse(fs.readFileSync(file, 'utf8')) as Catalog;
  return _cat;
}

export function findProduct(code: string | null): Product | undefined {
  if (!code) return undefined;
  return catalog().products.find((p) => p.code === code);
}

// ───────── หมวดสินค้า (สำหรับขั้น CHOICE) — อ่านจากคลังที่แก้ผ่าน UI ─────────
export function categories(): Category[] {
  return getCategories();
}
/** หมวดนี้คิดราคาอัตโนมัติได้ไหม = มีสินค้าที่ผูกไว้และเป็นสถานะ approved อย่างน้อย 1 ตัว */
export function isPriceableCategory(key: string | null): boolean {
  const c = categoryByKey(key);
  if (!c) return false;
  return c.productCodes.some((code) => findProduct(code)?.status === 'approved');
}
export function categoryByKey(key: string | null): Category | undefined {
  if (!key) return undefined;
  return categories().find((c) => c.key === key);
}
/** ปุ่มหมวดที่จะแสดงให้ลูกค้าเลือก (label) */
export function categoryLabels(): string[] {
  return categories().map((c) => c.label);
}
/** จับข้อความอิสระ/ปุ่มที่ลูกค้าพิมพ์ → หมวด */
export function matchCategory(text: string): Category | null {
  const t = normalizeCompactText(text);
  for (const c of categories()) {
    if (textIncludes(text, c.label) || normalizeCompactText(c.label) === t) return c;
  }
  for (const c of categories()) {
    if (c.keywords.some((k) => textIncludes(text, k) || fuzzyIncludes(text, k, { minLength: 5 }))) return c;
  }
  return null;
}

export type GateResult =
  | { decision: 'approved'; product: Product }
  | { decision: 'review'; reason: string; product?: Product };

/**
 * ตัดสินว่าสินค้าเข้าเกณฑ์คิดราคาอัตโนมัติได้ไหม
 * - ไม่เจอรหัส / confidence ต่ำ → ส่งคนประเมิน
 * - เจอแต่ status=review (งานสั่งทำ) → ส่งคนประเมิน
 * - approved + confidence พอ → ผ่าน
 */
export function productGate(code: string | null, confidence: number): GateResult {
  const p = findProduct(code);
  if (!p) return { decision: 'review', reason: 'ระบุสินค้าไม่ได้ / ไม่อยู่ในรายการอนุมัติ' };
  if (p.status !== 'approved')
    return { decision: 'review', reason: p.reviewReason || 'สินค้าต้องประเมินราคาโดยทีมงาน', product: p };
  if (confidence < 0.7)
    return { decision: 'review', reason: `ความมั่นใจในการระบุสินค้าต่ำ (${confidence})`, product: p };
  return { decision: 'approved', product: p };
}
