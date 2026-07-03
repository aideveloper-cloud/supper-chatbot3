import fs from 'fs';
import path from 'path';
import type { BomLine } from './types';

// ───────── คลังไฟล์ BOM (.md) ที่อัปโหลด/แก้ผ่าน UI ─────────
// เก็บใน bom/ — แต่ละไฟล์นิยาม BOM ต่อรหัสสินค้า (parse ตารางมาคิดราคาจริง)
const DIR = path.join(process.cwd(), 'bom');

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }

export function listBomFiles(): { name: string; content: string }[] {
  ensure();
  return fs.readdirSync(DIR)
    .filter((f) => f.endsWith('.md') && !f.startsWith('logic-')) // logic-*.md = BOM logic ต่อหมวด (แยกจัดการ)
    .map((f) => ({ name: f, content: fs.readFileSync(path.join(DIR, f), 'utf8') }));
}

export function saveBomFile(name: string, content: string): string {
  ensure();
  let safe = path.basename(name).replace(/[^a-zA-Z0-9ก-๙._-]/g, '_');
  if (!safe.endsWith('.md')) safe += '.md';
  fs.writeFileSync(path.join(DIR, safe), content, 'utf8');
  return safe;
}

export function deleteBomFile(name: string) {
  const f = path.join(DIR, path.basename(name));
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

// ───────── BOM logic ต่อหมวด (สูตร/วิธีคำนวณจำนวนวัสดุ) เก็บที่ bom/logic-<key>.md ─────────
export const BOM_CATEGORIES = [
  { key: 'net', label: 'รั้วตาข่าย', hint: 'คำนวณจำนวนม้วน (50ม. ก่อน แล้ว 30ม. ปัดขึ้น)' },
  { key: 'steelmesh', label: 'รั้วตะแกรงเหล็ก', hint: 'คำนวณจำนวนแผง/เสา/พุก จากความยาว + ขนาดแผง' },
  { key: 'gate', label: 'ประตู', hint: 'คิดราคาจากตารางสำเร็จรูป (lookup) — ไม่แตกจำนวนวัสดุ' },
];
const safeKey = (key: string) => path.basename(String(key || '')).replace(/[^a-zA-Z0-9_-]/g, '') || 'x';
const logicFile = (key: string) => path.join(DIR, `logic-${safeKey(key)}.md`);

export function getCategoryLogic(key: string): string {
  ensure();
  try { return fs.readFileSync(logicFile(key), 'utf8'); } catch { return ''; }
}
export function saveCategoryLogic(key: string, content: string): void {
  ensure();
  fs.writeFileSync(logicFile(key), content, 'utf8');
}
export function listCategoryLogic() {
  return BOM_CATEGORIES.map((c) => ({ ...c, content: getCategoryLogic(c.key) }));
}

export interface BomDef { code: string; title: string; laborPerUnit?: number; marginPct?: number; bom: BomLine[] }

/** แปลงเนื้อหา .md → นิยาม BOM ต่อสินค้า (อ่านหัวข้อ ## <code> + ตารางวัสดุ) */
export function parseBomMd(content: string): BomDef[] {
  const defs: BomDef[] = [];
  const sections = content.split(/\n(?=##\s)/);
  for (const sec of sections) {
    const head = sec.match(/^##\s+(.+)$/m);
    if (!head) continue;
    const title = head[1].trim();
    // รหัสสินค้า = token แรก ก่อน em-dash/pipe/colon หรือช่องว่าง (อย่าตัดขีดในรหัส เช่น CL-200)
    const code = title.split(/\s*[—–|:]\s*/)[0].trim().split(/\s+/)[0];
    if (!code) continue;
    const labor = sec.match(/ค่าแรง[^:：]*[:：]\s*([\d.]+)/);
    const margin = sec.match(/กำไร[^:：]*[:：]\s*([\d.]+)/);
    const bom: BomLine[] = [];
    for (const line of sec.split('\n')) {
      const l = line.trim();
      if (!l.startsWith('|')) continue;
      if (/วัสดุ|รายการ|---/.test(l)) continue; // หัวตาราง/เส้นคั่น
      const cells = l.split('|').slice(1, -1).map((c) => c.trim());
      if (cells.length < 4 || !cells[0]) continue;
      bom.push({ item: cells[0], qtyPerUnit: parseFloat(cells[1]) || 0, unit: cells[2] || '', cost: parseFloat(cells[3]) || 0 });
    }
    if (bom.length) defs.push({ code, title, laborPerUnit: labor ? parseFloat(labor[1]) : undefined, marginPct: margin ? parseFloat(margin[1]) : undefined, bom });
  }
  return defs;
}

/** รวมนิยาม BOM จากทุกไฟล์ → map ตามรหัสสินค้า (ไฟล์ทีหลังทับ) */
export function bomOverrides(): Record<string, BomDef> {
  const map: Record<string, BomDef> = {};
  for (const f of listBomFiles()) {
    for (const def of parseBomMd(f.content)) map[def.code] = def;
  }
  return map;
}
