import fs from 'fs';
import path from 'path';

// ───────── คำพูดบอทที่ "แก้" ไว้ตอนทดลองคุย (override คำถาม qualify ต่อหมวด+ฟิลด์) ─────────
// key = "<category>:<field>" → ข้อความที่ต้องการให้บอทพูด (ใช้ verbatim ไม่ผ่าน AI เรียบเรียง)
const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'phrasing.json');

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }
function read(): Record<string, string> {
  ensure();
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, string>; } catch { return {}; }
}
function write(map: Record<string, string>) { ensure(); fs.writeFileSync(FILE, JSON.stringify(map, null, 2), 'utf8'); }

const key = (category: string | null | undefined, field: string) => `${category || ''}:${field}`;

/** คืนคำพูดที่แก้ไว้สำหรับ (หมวด, ฟิลด์) — ไม่มี = null */
export function getPhrasing(category: string | null | undefined, field: string): string | null {
  if (!field) return null;
  const v = read()[key(category, field)];
  return v && v.trim() ? v : null;
}

/** บันทึก/ลบคำพูดที่แก้ (ข้อความว่าง = ลบ) */
export function setPhrasing(category: string | null | undefined, field: string, text: string): void {
  const map = read();
  const k = key(category, field);
  if (text && text.trim()) map[k] = text.trim().slice(0, 1000);
  else delete map[k];
  write(map);
}

export interface PhrasingEntry { category: string; field: string; text: string }
export function listPhrasing(): PhrasingEntry[] {
  return Object.entries(read()).map(([k, text]) => {
    const i = k.indexOf(':');
    return { category: k.slice(0, i), field: k.slice(i + 1), text };
  });
}
