import fs from 'fs';
import path from 'path';

// ───────── คลังรูปภาพกลางของแชตบอต (เลือกมาแนบ Q&A / ใช้ตอบ "ขอรูป") ─────────
// เก็บรายการที่ data/image-library.json · ไฟล์รูปจริงอยู่ public/uploads/
const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'image-library.json');
const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads');

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }
function read(): ImageItem[] { ensure(); try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) as ImageItem[]; } catch { return []; } }
function write(list: ImageItem[]) { ensure(); fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8'); }

let _seq = 0;
const newId = () => `img_${Date.now().toString(36)}${(_seq++).toString(36)}`;

export interface ImageItem { id: string; url: string; label: string; category: string; createdAt: number }

export function listImages(): ImageItem[] { return read(); }
export function imagesByCategory(category?: string | null): string[] {
  const list = read();
  const cat = category || '';
  // รูปของหมวดนั้น + รูปทั่วไป (general/ว่าง)
  return list.filter((i) => i.category === cat || !i.category || i.category === 'general').map((i) => i.url);
}

/** บันทึกไฟล์รูปจาก data URL → public/uploads → คืน path /uploads/... */
export function saveImageFile(dataUrl: string): string {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl || '');
  if (!m) throw new Error('รูปไม่ถูกต้อง (ต้องเป็น data URL)');
  const ext = (m[1].split('/')[1] || 'png').replace('+xml', '').replace('jpeg', 'jpg').replace('svg', 'png');
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `lib_${Date.now().toString(36)}_${(_seq++).toString(36)}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(m[2], 'base64'));
  return `/uploads/${name}`;
}

export function addImage(input: { url?: string; dataUrl?: string; label?: string; category?: string }): ImageItem {
  const url = input.dataUrl ? saveImageFile(input.dataUrl) : (input.url || '').slice(0, 500);
  if (!url) throw new Error('ต้องมีรูป (อัปโหลดหรือ URL)');
  const item: ImageItem = { id: newId(), url, label: (input.label || '').slice(0, 200), category: (input.category || '').slice(0, 50), createdAt: Date.now() };
  const list = read(); list.unshift(item); write(list);
  return item;
}

export function updateImage(id: string, patch: { label?: string; category?: string }): void {
  const list = read(); const it = list.find((x) => x.id === id);
  if (!it) throw new Error('ไม่พบรูป');
  if (patch.label !== undefined) it.label = patch.label.slice(0, 200);
  if (patch.category !== undefined) it.category = patch.category.slice(0, 50);
  write(list);
}

export function deleteImage(id: string): void {
  write(read().filter((x) => x.id !== id)); // ลบจากคลัง (ไฟล์จริงคงไว้ เผื่อ Q&A อื่นอ้างอิงอยู่)
}
