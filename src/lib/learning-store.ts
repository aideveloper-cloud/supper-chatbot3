import fs from 'fs';
import path from 'path';
import { fuzzyIncludes, normalizeCompactText, normalizeUserText, textIncludes } from './text-match';

// ───────── ฐานความรู้ (Q&A) + คิวคำถามที่ตอบไม่ได้ (AI Learning) ─────────
// นโยบาย: บอท "ห้ามเดา" — ตอบได้เฉพาะจากฐานความรู้นี้เท่านั้น
// คำถามที่ไม่มีคำตอบ → เก็บเข้าคิว ให้คนกรอกคำตอบใน UI แล้วบอทจึง "เรียนรู้" ไว้ตอบครั้งหน้า

const DIR = path.join(process.cwd(), 'data');
const KB_FILE = path.join(DIR, 'knowledge.json');
const Q_FILE = path.join(DIR, 'learning-queue.json');

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }
function readJson<T>(file: string, def: T): T {
  ensure();
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return def; }
}
function writeJson(file: string, v: unknown) { ensure(); fs.writeFileSync(file, JSON.stringify(v, null, 2), 'utf8'); }

let _seq = 0;
function newId(prefix: string) { return `${prefix}_${Date.now().toString(36)}${(_seq++).toString(36)}`; }

export interface KbEntry { id: string; question: string; answer: string; keywords: string[]; category?: string; images?: string[]; createdAt: number; updatedAt?: number }
export interface LearnItem {
  id: string; question: string; caseId?: string; lineUserId?: string; category?: string;
  status: 'pending' | 'answered' | 'dismissed'; answer?: string; keywords?: string[];
  customerImages?: string[]; answerImages?: string[];
  createdAt: number; answeredAt?: number; count: number;
}

export function getKnowledge(): KbEntry[] { return readJson<KbEntry[]>(KB_FILE, []); }
export function getQueue(): LearnItem[] { return readJson<LearnItem[]>(Q_FILE, []); }
export function pendingCount(): number { return getQueue().filter((q) => q.status === 'pending').length; }

const norm = (s: string) => normalizeCompactText(s);

function deriveKeywords(question: string): string[] {
  return (question || '')
    .replace(/[?？.,!]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !/^(ครับ|ค่ะ|คะ|ไหม|มั้ย|อะไร|ยังไง|หรือ|และ|กับ|ที่|ของ)$/.test(w))
    .slice(0, 6);
}

// ── ตรวจว่าเป็น "คำถาม" ไหม ──
const Q_WORDS = [
  'ไหม', 'มั้ย', 'หรือเปล่า', 'รึเปล่า', 'หรือไม่', 'ยังไง', 'อย่างไร', 'เท่าไหร่', 'เท่าไร',
  'กี่', 'ทำไม', 'เมื่อไหร่', 'ไหน', 'ใคร', 'อะไร', 'สอบถาม', 'ขอถาม', 'อยากทราบ', 'อยากรู้',
  'รับประกัน', 'ผ่อน', 'กี่วัน', 'กี่ปี', 'กี่บาท', 'มีบริการ', 'ได้ไหม', 'ได้มั้ย',
  'แบบไหน', 'รุ่นไหน', 'รุ่นอะไร', 'ประเภทไหน', 'ต่างกันยังไง', 'ต่างกันอย่างไร', 'แนะนำ',
];
export function isQuestion(text: string): boolean {
  const t = normalizeUserText(text);
  return /[?？]/.test(t)
    || Q_WORDS.some((w) => textIncludes(t, w) || fuzzyIncludes(t, w, { minLength: 5, maxDistance: 1 }))
    || /มี.{0,20}(อะไรบ้าง|แบบ.*บ้าง|รุ่น.*บ้าง|ประเภท.*บ้าง)/.test(t);
}

// ── หาคำตอบจากฐานความรู้ (ถ้ามั่นใจพอ) — ไม่มี = null (ห้ามเดา) ──
export function findAnswer(text: string, category?: string): KbEntry | null {
  const t = norm(text);
  if (!t) return null;
  let best: KbEntry | null = null;
  let bestScore = 0;
  for (const e of getKnowledge()) {
    if (category && e.category && e.category !== category) continue; // ระบุหมวด → ต้องตรง (เว้นว่าง=ทั่วไป)
    let score = 0;
    for (const kw of e.keywords || []) {
      const k = norm(kw);
      if (!k) continue;
      if (textIncludes(t, k)) score += Math.max(1, k.length / 4);
      else if (fuzzyIncludes(t, k, { minLength: 5 })) score += Math.max(1, k.length / 7);
    }
    const q = norm(e.question);
    if (q && t.length > 3 && (textIncludes(t, q) || textIncludes(q, t))) score += 3;
    else if (q && fuzzyIncludes(t, q, { minLength: 8, maxDistance: 2 })) score += 1.5;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return bestScore >= 1 ? best : null;
}

// ── เก็บคำถามที่ตอบไม่ได้เข้าคิว (รวมซ้ำ + เพิ่ม count) — รองรับรูปที่ลูกค้าส่งมา ──
export function recordUnanswered(question: string, caseId?: string, lineUserId?: string, category?: string, customerImages?: string[]): LearnItem {
  const q = getQueue();
  // รวมซ้ำเฉพาะคำถามข้อความล้วน (คำถามที่มีรูปเก็บแยกทุกครั้ง เพราะรูปต่างกัน)
  const dup = !customerImages?.length && q.find((i) => i.status === 'pending' && !i.customerImages?.length && norm(i.question) === norm(question));
  if (dup) { dup.count = (dup.count || 1) + 1; writeJson(Q_FILE, q); return dup; }
  const item: LearnItem = {
    id: newId('q'), question: (question || (customerImages?.length ? '(ลูกค้าส่งรูปมาถาม)' : '')).slice(0, 500),
    caseId, lineUserId, category, status: 'pending',
    customerImages: customerImages && customerImages.length ? customerImages.slice(0, 5) : undefined,
    createdAt: Date.now(), count: 1,
  };
  q.unshift(item);
  writeJson(Q_FILE, q);
  return item;
}

// ── คน "สอน" คำตอบ → ปิดคิว + เพิ่มเข้าฐานความรู้ (เลือกหมวด + แนบรูปได้) ──
export function answerQueueItem(id: string, answer: string, keywords?: string[], images?: string[], category?: string): LearnItem {
  const q = getQueue();
  const it = q.find((i) => i.id === id);
  if (!it) throw new Error('ไม่พบคำถามในคิว');
  const cat = category !== undefined ? (category || undefined) : it.category;
  it.status = 'answered'; it.answer = answer; it.answeredAt = Date.now(); it.category = cat;
  it.keywords = keywords && keywords.length ? keywords : deriveKeywords(it.question);
  it.answerImages = images && images.length ? images : undefined;
  writeJson(Q_FILE, q);
  addKb({ question: it.question, answer, keywords: it.keywords, category: cat, images });
  return it;
}

export function dismissQueueItem(id: string) {
  const q = getQueue();
  const it = q.find((i) => i.id === id);
  if (it) { it.status = 'dismissed'; writeJson(Q_FILE, q); }
}

export function addKb(input: { question: string; answer: string; keywords?: string[]; category?: string; images?: string[] }): KbEntry {
  const kb = getKnowledge();
  const entry: KbEntry = {
    id: newId('kb'),
    question: (input.question || '').slice(0, 500),
    answer: (input.answer || '').slice(0, 4000),
    keywords: (input.keywords && input.keywords.length ? input.keywords : deriveKeywords(input.question)).map((k) => k.slice(0, 60)),
    category: input.category || undefined,
    images: input.images && input.images.length ? input.images.slice(0, 10) : undefined,
    createdAt: Date.now(),
  };
  kb.unshift(entry);
  writeJson(KB_FILE, kb);
  return entry;
}

export function updateKb(id: string, patch: Partial<Pick<KbEntry, 'question' | 'answer' | 'keywords' | 'category' | 'images'>>) {
  const kb = getKnowledge();
  const e = kb.find((x) => x.id === id);
  if (!e) throw new Error('ไม่พบรายการในฐานความรู้');
  if (patch.question !== undefined) e.question = patch.question.slice(0, 500);
  if (patch.answer !== undefined) e.answer = patch.answer.slice(0, 4000);
  if (patch.keywords !== undefined) e.keywords = patch.keywords.map((k) => k.slice(0, 60));
  if (patch.category !== undefined) e.category = patch.category || undefined;
  if (patch.images !== undefined) e.images = patch.images.length ? patch.images.slice(0, 10) : undefined;
  e.updatedAt = Date.now();
  writeJson(KB_FILE, kb);
  return e;
}

export function deleteKb(id: string) {
  writeJson(KB_FILE, getKnowledge().filter((x) => x.id !== id));
}

// ───────── เอกสารฐานความรู้ (อัปโหลด .md/.txt/.csv เพิ่มได้เรื่อย ๆ) ─────────
const KDIR = path.join(process.cwd(), 'knowledge');
function kensure() { if (!fs.existsSync(KDIR)) fs.mkdirSync(KDIR, { recursive: true }); }

export interface DocInfo { name: string; size: number; updatedAt: number }
export function listDocs(): DocInfo[] {
  kensure();
  return fs.readdirSync(KDIR)
    .filter((f) => /\.(md|txt|csv)$/i.test(f))
    .map((f) => { const st = fs.statSync(path.join(KDIR, f)); return { name: f, size: st.size, updatedAt: st.mtimeMs }; })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
export function getDoc(name: string): string {
  kensure();
  try { return fs.readFileSync(path.join(KDIR, path.basename(name)), 'utf8'); } catch { return ''; }
}
export function saveDoc(name: string, content: string): string {
  kensure();
  let s = path.basename(name).replace(/[^a-zA-Z0-9ก-๙._-]/g, '_') || 'doc';
  if (!/\.(md|txt|csv)$/i.test(s)) s += '.md';
  fs.writeFileSync(path.join(KDIR, s), content, 'utf8');
  return s;
}
export function deleteDoc(name: string) {
  const f = path.join(KDIR, path.basename(name));
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

// ───────── RAG: รวม corpus + ดึงบริบทที่เกี่ยวข้อง ─────────
export interface Chunk { source: string; text: string }

function chunkDoc(name: string, content: string): Chunk[] {
  const out: Chunk[] = [];
  // แบ่งตามหัวข้อ markdown หรือย่อหน้า (เว้นบรรทัดคู่)
  const parts = content.split(/\n(?=#{1,6}\s)|\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    if (p.length <= 900) out.push({ source: name, text: p });
    else for (let i = 0; i < p.length; i += 800) out.push({ source: name, text: p.slice(i, i + 800) });
  }
  return out;
}

/** ก้อนความรู้: Q&A ที่สอนไว้ + เอกสารที่อัปโหลด
 *  ถ้าระบุ category → ใช้เฉพาะ Q&A ของหมวดนั้น + Q&A ทั่วไป (ไม่ระบุหมวด) · เอกสารถือเป็นความรู้ทั่วไปเสมอ */
export function buildCorpus(category?: string): Chunk[] {
  const chunks: Chunk[] = [];
  for (const e of getKnowledge()) {
    if (category && e.category && e.category !== category) continue; // หมวดไม่ตรง (และไม่ใช่ทั่วไป) → ข้าม
    chunks.push({ source: e.category ? `Q&A:${e.category}` : 'Q&A:ทั่วไป', text: `ถาม: ${e.question}\nตอบ: ${e.answer}` });
  }
  for (const d of listDocs()) chunks.push(...chunkDoc(d.name, getDoc(d.name)));
  return chunks;
}

const CTX_BUDGET = 9000; // งบบริบท (ตัวอักษร) ที่ส่งให้ Claude

const RAG_STOP_WORDS = new Set([
  'ครับ', 'ค่ะ', 'คะ', 'คับ', 'ไหม', 'มั้ย', 'ได้', 'อยาก', 'ขอ', 'สอบถาม', 'หน่อย',
  'อะไร', 'ยังไง', 'อย่างไร', 'หรือ', 'และ', 'กับ', 'ที่', 'ของ', 'ให้', 'มี',
]);

const RAG_ANCHORS = [
  'รั้วตาข่าย', 'ตาข่ายถัก', 'chain link', 'chainlink', 'ไวร์เมช', 'วายเมช', 'ไทยยูโรเฟนซ์',
  'รั้วสำเร็จรูป', 'รั้ว', 'ตาข่าย', 'ประตู', 'เหล็ก', 'เสา', 'ลวด',
  'ราคา', 'สเปก', 'ขนาด', 'ความสูง', 'ความยาว', 'ช่อง', 'เมตร', 'ม้วน', 'แผง',
  'ติดตั้ง', 'จัดส่ง', 'ส่งของ', 'ขนส่ง', 'ปลายทาง', 'รับประกัน', 'ประกัน',
  'มัดจำ', 'โอนก่อน', 'โอน', 'ชำระเงิน', 'ชำระ', 'ผ่อน',
  'เวลาทำการ', 'เปิดกี่โมง', 'เปิด', 'สาขา', 'ที่อยู่', 'เบอร์โทร', 'โทร',
];

function ragTerms(query: string): string[] {
  const raw = normalizeUserText(query);
  const terms = new Set<string>();

  for (const w of raw.split(/[\s,.;:!?？。()[\]{}"'“”‘’|/\\]+/)) {
    const term = norm(w);
    if (term.length >= 3 && !RAG_STOP_WORDS.has(term)) terms.add(term);
  }

  const nq = norm(raw);
  for (const a of RAG_ANCHORS) {
    const term = norm(a);
    if (term && textIncludes(nq, term)) terms.add(term);
  }

  return [...terms].filter((t) => t.length >= 2 && !RAG_STOP_WORDS.has(t));
}

function ragTermMatches(text: string, term: string): boolean {
  // "ผ่อน" ในภาษาไทยอาจโผล่ในคำว่า "พักผ่อน" ซึ่งไม่เกี่ยวกับ policy ผ่อนชำระ
  if (term === 'ผ่อน') return /(ผ่อนชำระ|ผ่อนจ่าย|ผ่อนได้|ผ่อนสินค้า|แบ่งจ่าย|installment)/i.test(text);
  return textIncludes(text, term) || fuzzyIncludes(text, term, { minLength: 5 });
}

/** คัด lexical top-K เฉพาะคำสำคัญจริง เพื่อกัน context ไม่เกี่ยวข้องหลุดไปให้ AI เดา */
export function retrieveContext(query: string, category?: string, k = 12): { context: string; hits: number; totalChunks: number } {
  const corpus = buildCorpus(category);
  if (corpus.length === 0) return { context: '', hits: 0, totalChunks: 0 };
  const terms = ragTerms(query);
  if (terms.length === 0) return { context: '', hits: 0, totalChunks: corpus.length };
  const scored = corpus.map((c) => {
    const t = norm(c.text); let s = 0;
    for (const term of terms) if (ragTermMatches(t, term)) s += term.length >= 4 ? 2 : 1;
    return { c, s };
  }).sort((a, b) => b.s - a.s);
  const picked: Chunk[] = [];
  let used = 0;
  for (const { c, s } of scored) {
    if (s <= 0) break;
    if (used + c.text.length > CTX_BUDGET) continue;
    picked.push(c); used += c.text.length;
    if (picked.length >= k) break;
  }
  if (picked.length === 0) return { context: '', hits: 0, totalChunks: corpus.length };
  const context = picked.map((c, i) => `[${i + 1}] (${c.source})\n${c.text}`).join('\n\n');
  return { context, hits: picked.length, totalChunks: corpus.length };
}
