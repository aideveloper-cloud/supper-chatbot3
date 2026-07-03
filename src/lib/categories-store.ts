import fs from 'fs';
import path from 'path';
import type { Category, QualifyStep } from './types';

// ───────── คลังหมวดสินค้า (CHOICE) ที่แก้ได้เองผ่านหน้าแอดมิน ─────────
// เก็บใน data/categories.json — ครั้งแรก seed จาก categories ใน approved-products.json
const FILE = path.join(process.cwd(), 'data', 'categories.json');
const SEED = path.join(process.cwd(), 'data', 'approved-products.json');

function seed(): Category[] {
  try {
    const cat = JSON.parse(fs.readFileSync(SEED, 'utf8'));
    return Array.isArray(cat.categories) ? cat.categories : [];
  } catch {
    return [];
  }
}
function read(): Category[] | null {
  try {
    const v = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function write(list: Category[]) {
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8');
}

export function getCategories(): Category[] {
  let list = read();
  if (!list) {
    list = seed();
    write(list);
  }
  return list;
}
export function saveCategories(list: Category[]): Category[] {
  write(list);
  return list;
}

function genKey(existing: Category[]): string {
  const keys = new Set(existing.map((c) => c.key));
  let n = existing.length + 1;
  while (keys.has('c' + n)) n++;
  return 'c' + n;
}

export function addCategory(label: string): Category[] {
  const list = getCategories();
  const l = label.trim();
  if (l && !list.some((c) => c.label === l))
    list.push({ key: genKey(list), label: l, keywords: [], productCodes: [] });
  return saveCategories(list);
}
export function removeCategory(key: string): Category[] {
  return saveCategories(getCategories().filter((c) => c.key !== key));
}
export function renameCategory(key: string, label: string): Category[] {
  const list = getCategories();
  const c = list.find((x) => x.key === key);
  if (c && label.trim()) c.label = label.trim();
  return saveCategories(list);
}
export function addKeyword(key: string, kw: string): Category[] {
  const list = getCategories();
  const c = list.find((x) => x.key === key);
  const k = kw.trim();
  if (c && k && !c.keywords.includes(k)) c.keywords.push(k);
  return saveCategories(list);
}
export function removeKeyword(key: string, kw: string): Category[] {
  const list = getCategories();
  const c = list.find((x) => x.key === key);
  if (c) c.keywords = c.keywords.filter((x) => x !== kw);
  return saveCategories(list);
}

// ───────── QUALIFY flow ต่อหมวด ─────────
const step = (field: string, question: string, opts: Partial<QualifyStep> = {}): QualifyStep => ({
  id: field, field, question, options: opts.options || [], required: opts.required !== false, showIf: opts.showIf,
});

/** flow เริ่มต้น: หมวดที่ผูกสินค้า = ถามขนาด+ติดตั้ง · หมวดที่ไม่ผูก = ถามรายละเอียดสั้น ๆ */
export function defaultQualifyFlow(cat: Category): QualifyStep[] {
  if (cat.productCodes.length > 0) {
    return [
      step('model', 'สนใจรุ่น/ประเภทไหนครับ'),
      step('height', 'ต้องการความสูงประมาณเท่าไหร่ครับ'),
      step('quantity', 'ความยาวหรือขนาดพื้นที่ประมาณกี่เมตรครับ'),
      step('install', 'ต้องการให้ติดตั้งด้วยไหมครับ', { options: ['ติดตั้ง', 'ไม่ติดตั้ง'] }),
      step('province', 'ติดตั้งที่จังหวัดอะไรครับ', { showIf: { field: 'install', equals: 'ติดตั้ง' } }),
      step('site', 'หน้างานเป็นสถานที่แบบไหนครับ (บ้าน/โรงงาน/ที่ดิน)', { showIf: { field: 'install', equals: 'ติดตั้ง' } }),
      step('contact', 'สุดท้ายขอชื่อและเบอร์ติดต่อกลับด้วยครับ'),
    ];
  }
  return [
    step('detail', 'รบกวนเล่ารายละเอียดที่ต้องการสั้น ๆ ครับ'),
    step('contact', 'ขอชื่อและเบอร์ติดต่อกลับด้วยครับ ทีมงานจะประเมินราคาให้ครับ'),
  ];
}

/** flow ที่ใช้จริง: ใช้ตามที่ตั้งไว้ตรง ๆ (ไม่บังคับเติมขั้น "ขอชื่อ-เบอร์" อัตโนมัติแล้ว
 *  — ให้ตั้งเองตามต้องการ จะได้ไม่รีบถามเบอร์กลางทาง) */
export function getFlow(cat: Category): QualifyStep[] {
  return cat.qualifyFlow && cat.qualifyFlow.length ? cat.qualifyFlow : defaultQualifyFlow(cat);
}

export function setQualify(key: string, steps: QualifyStep[]): Category[] {
  const list = getCategories();
  const c = list.find((x) => x.key === key);
  if (c) c.qualifyFlow = steps;
  return saveCategories(list);
}
