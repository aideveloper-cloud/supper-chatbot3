import fs from 'fs';
import path from 'path';
import { imagesByCategory } from './image-library-store';

// ───────── คลังรูปสินค้าต่อหมวด (data/images.json + คลังรูปกลาง) ─────────
// อ่านสดทุกครั้ง เพื่อให้แก้ไฟล์แล้วมีผลทันที
function all(): Record<string, string[]> {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'images.json'), 'utf8'));
  } catch {
    return {};
  }
}

/** รูปของหมวดที่เลือก: คลังรูปกลาง (ตามหมวด) + images.json (ยังไม่เลือกหมวด = general) */
export function imagesFor(catKey?: string | null): string[] {
  const m = all();
  const json = (catKey && Array.isArray(m[catKey]) ? m[catKey] : m.general) || [];
  const merged = [...imagesByCategory(catKey), ...json].filter((u) => typeof u === 'string' && u.length > 0);
  return [...new Set(merged)]; // ตัดซ้ำ
}
