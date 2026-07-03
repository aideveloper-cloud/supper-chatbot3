import fs from 'fs';
import path from 'path';

// ───────── โหลดไฟล์กฎ (.md) มาเป็น context ให้ AI ─────────
// อ่านสดทุกครั้ง เพื่อให้แก้ไฟล์กฎแล้วมีผลทันทีโดยไม่ต้องรีสตาร์ท
const RULES_DIR = path.join(process.cwd(), 'rules');

export function rule(name: string): string {
  const file = path.join(RULES_DIR, name.endsWith('.md') ? name : `${name}.md`);
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return `(ไม่พบไฟล์กฎ ${name})`;
  }
}

/** ดึง bullet (`- `) จากหัวข้อ (`##`) แรกที่มี headingKeyword */
export function ruleBullets(name: string, headingKeyword: string): string[] {
  const md = rule(name);
  const lines = md.split('\n');
  const out: string[] = [];
  let inSection = false;
  for (const l of lines) {
    if (/^#{1,6}\s/.test(l)) inSection = l.includes(headingKeyword); // เจอหัวข้อใหม่ → เช็คว่าตรงไหม
    else if (inSection && /^\s*-\s+/.test(l)) out.push(l.replace(/^\s*-\s+/, '').trim());
  }
  return out.filter(Boolean);
}

/** ดึงรายการ "ตัวอย่าง" (bullet `- `) จากหัวข้อที่มีคำว่า "ตัวอย่าง" ในไฟล์กฎ */
export function ruleExamples(name: string): string[] {
  return ruleBullets(name, 'ตัวอย่าง');
}
