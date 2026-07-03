import fs from 'fs';
import path from 'path';
import { STAGES } from './journey';

// ───────── Logic ต่อ stage (อัปโหลด/แก้ .md ให้ AI อ่านเพื่อจัด stage) ─────────
const DIR = path.join(process.cwd(), 'journey-logic');
function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }
const safe = (key: string) => path.basename(String(key || '')).replace(/[^a-zA-Z0-9_-]/g, '') || 'x';
const fileFor = (key: string) => path.join(DIR, `${safe(key)}.md`);

export function getStageLogic(key: string): string {
  ensure();
  try { return fs.readFileSync(fileFor(key), 'utf8'); } catch { return ''; }
}
export function saveStageLogic(key: string, content: string): void {
  ensure();
  fs.writeFileSync(fileFor(key), String(content || '').slice(0, 20000), 'utf8');
}
export function listStageLogic(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of STAGES) out[s.key] = getStageLogic(s.key);
  return out;
}
/** รวม logic ทุก stage เป็นข้อความเดียวสำหรับป้อนให้ AI */
export function allStageLogicText(): string {
  return STAGES.map((s) => {
    const lg = getStageLogic(s.key).trim();
    return `### Stage: ${s.key} (${s.th} / ${s.label})\n${s.desc}${lg ? `\nเงื่อนไขเพิ่มเติม (จากแอดมิน):\n${lg}` : ''}`;
  }).join('\n\n');
}
