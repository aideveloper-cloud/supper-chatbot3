import fs from 'fs';
import path from 'path';
import { getCategories } from './categories-store';

// ───────── กฎ Price Checker / Price QC ต่อหมวด (อัปโหลด/แก้ผ่าน UI) ─────────
// เก็บใน price-rules/<kind>-<categoryKey>.md
const DIR = path.join(process.cwd(), 'price-rules');
function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }

export type PriceKind = 'checker' | 'qc';
// sanitize key กัน path traversal (เช่น ../) ก่อนนำไปต่อเป็นชื่อไฟล์
const safeKey = (key: string) => path.basename(String(key || '')).replace(/[^a-zA-Z0-9ก-๙._-]/g, '_') || 'unknown';
const fileFor = (kind: PriceKind, key: string) => path.join(DIR, `${kind}-${safeKey(key)}.md`);

export function defaultTemplate(kind: PriceKind, label: string): string {
  if (kind === 'checker') {
    return `# Price Checker: ${label}\n> กฎปิด/ปรับราคาของหมวดนี้ (อัปโหลด/แก้ได้)\n- ปัดเศษ (บาท): 1\n`;
  }
  return `# Price QC: ${label}\n> เกณฑ์ตรวจราคาของหมวดนี้ (0 = ไม่จำกัด)\n- กำไรขั้นต่ำ%: 10\n- กำไรสูงสุด%: 70\n- ราคาต่อหน่วยสูงสุด: 0\n- ยอดสุทธิขั้นต่ำ: 0\n- ยอดสุทธิสูงสุด: 0\n`;
}

export function getPriceRule(kind: PriceKind, key: string): string {
  ensure();
  try { return fs.readFileSync(fileFor(kind, key), 'utf8'); } catch { return ''; }
}
export function savePriceRule(kind: PriceKind, key: string, content: string) {
  ensure();
  fs.writeFileSync(fileFor(kind, key), content, 'utf8');
}
export function deletePriceRule(kind: PriceKind, key: string) {
  const f = fileFor(kind, key);
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

/** รายการกฎต่อหมวด (ถ้าไม่มีไฟล์ แสดงเทมเพลตเริ่มต้น) */
export function listPriceRules(kind: PriceKind) {
  return getCategories().map((c) => {
    const content = getPriceRule(kind, c.key);
    return { key: c.key, label: c.label, content: content || defaultTemplate(kind, c.label), custom: !!content };
  });
}

function num(content: string, ...keywords: string[]): number | undefined {
  for (const line of content.split('\n')) {
    if (!line.trim().startsWith('-')) continue;
    if (keywords.some((k) => line.includes(k))) {
      const m = line.match(/([\d.]+)/);
      if (m) return parseFloat(m[1]);
    }
  }
  return undefined;
}

export interface CheckerCfg { roundTo?: number }
export function checkerConfig(key: string): CheckerCfg {
  const c = getPriceRule('checker', key);
  if (!c) return {};
  return { roundTo: num(c, 'ปัดเศษ') };
}

export interface QcCfg { marginMin?: number; marginMax?: number; maxUnit?: number; minGrand?: number; maxGrand?: number }
export function qcConfig(key: string): QcCfg {
  const c = getPriceRule('qc', key);
  if (!c) return {};
  return {
    marginMin: num(c, 'กำไรขั้นต่ำ'),
    marginMax: num(c, 'กำไรสูงสุด'),
    maxUnit: num(c, 'ราคาต่อหน่วยสูงสุด'),
    minGrand: num(c, 'ยอดสุทธิขั้นต่ำ'),
    maxGrand: num(c, 'ยอดสุทธิสูงสุด'),
  };
}
