import fs from 'fs';
import path from 'path';
import { ruleExamples } from './rules';

// ───────── คลังข้อความ HOOK ที่แก้ได้เองผ่านหน้าแอดมิน ─────────
// เก็บใน data/hooks.json — ครั้งแรก seed จากตัวอย่างใน rules/ai1-hook.md
const FILE = path.join(process.cwd(), 'data', 'hooks.json');

function read(): string[] | null {
  try {
    const v = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function write(list: string[]) {
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8');
}

export function getHooks(): string[] {
  let list = read();
  if (!list) {
    list = ruleExamples('ai1-hook'); // seed จากไฟล์กฎ
    write(list);
  }
  return list;
}

export function setHooks(list: string[]): string[] {
  const clean = Array.from(new Set(list.map((s) => s.trim()).filter(Boolean)));
  write(clean);
  return clean;
}

export function addHook(text: string): string[] {
  const list = getHooks();
  const t = text.trim();
  if (t && !list.includes(t)) list.push(t);
  write(list);
  return list;
}

export function removeHook(index: number): string[] {
  const list = getHooks();
  if (index >= 0 && index < list.length) list.splice(index, 1);
  write(list);
  return list;
}
