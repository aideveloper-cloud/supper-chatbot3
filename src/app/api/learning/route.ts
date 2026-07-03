import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import {
  getKnowledge, getQueue, answerQueueItem, dismissQueueItem,
  addKb, updateKb, deleteKb, listDocs, saveDoc, deleteDoc,
} from '@/lib/learning-store';

export const dynamic = 'force-dynamic';

const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);
const kws = (v: unknown) =>
  (Array.isArray(v) ? v.map((x) => String(x)) : String(v ?? '').split(','))
    .map((s) => s.trim()).filter(Boolean).slice(0, 12);
const imgs = (v: unknown) =>
  (Array.isArray(v) ? v.map((x) => String(x).slice(0, 500)) : []).filter(Boolean).slice(0, 10);

export async function GET() {
  return NextResponse.json({ ok: true, knowledge: getKnowledge(), queue: getQueue(), docs: listDocs() });
}

export async function POST(req: NextRequest) {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* ignore */ }
  try {
    switch (b.action) {
      case 'answer': {           // สอนคำตอบให้คำถามในคิว → เข้าฐานความรู้ (เลือกหมวด + แนบรูปได้)
        const it = answerQueueItem(str(b.id, 100), str(b.answer, 4000), kws(b.keywords), imgs(b.images), str(b.category, 50));
        return NextResponse.json({ ok: true, item: it });
      }
      case 'dismiss':
        dismissQueueItem(str(b.id, 100));
        return NextResponse.json({ ok: true });
      case 'add_kb': {           // เพิ่ม FAQ เข้าฐานความรู้เอง (แนบรูปได้)
        const e = addKb({ question: str(b.question, 500), answer: str(b.answer, 4000), keywords: kws(b.keywords), category: str(b.category, 50) || undefined, images: imgs(b.images) });
        return NextResponse.json({ ok: true, entry: e });
      }
      case 'update_kb': {
        const e = updateKb(str(b.id, 100), { question: str(b.question, 500), answer: str(b.answer, 4000), keywords: kws(b.keywords), category: str(b.category, 50), images: imgs(b.images) });
        return NextResponse.json({ ok: true, entry: e });
      }
      case 'delete_kb':
        deleteKb(str(b.id, 100));
        return NextResponse.json({ ok: true });
      case 'upload_image': {      // อัปโหลดรูปประกอบความรู้ (data URL → ไฟล์ใน public/uploads)
        const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(str(b.dataUrl, 8_000_000));
        if (!m) return NextResponse.json({ ok: false, error: 'รูปไม่ถูกต้อง (ต้องเป็น data URL)' }, { status: 400 });
        const ext = (m[1].split('/')[1] || 'png').replace('+xml', '').replace('jpeg', 'jpg').replace('svg', 'png');
        const dir = path.join(process.cwd(), 'public', 'uploads');
        fs.mkdirSync(dir, { recursive: true });
        const name = `kb_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4).toString(36)}.${ext}`;
        fs.writeFileSync(path.join(dir, name), Buffer.from(m[2], 'base64'));
        return NextResponse.json({ ok: true, url: `/uploads/${name}` });
      }
      case 'upload_doc': {        // อัปโหลด/วางเอกสารฐานความรู้ (.md/.txt/.csv)
        const content = str(b.content, 500000);
        if (!content.trim()) return NextResponse.json({ ok: false, error: 'เอกสารว่าง' }, { status: 400 });
        const name = saveDoc(str(b.name, 120) || 'doc.md', content);
        return NextResponse.json({ ok: true, name });
      }
      case 'delete_doc':
        deleteDoc(str(b.name, 120));
        return NextResponse.json({ ok: true });
      default:
        return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
