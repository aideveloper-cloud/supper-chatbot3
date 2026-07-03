'use client';
import { useEffect, useState, useCallback } from 'react';

interface KbEntry { id: string; question: string; answer: string; keywords: string[]; category?: string; images?: string[]; createdAt: number }
interface LearnItem { id: string; question: string; category?: string; status: string; count: number; createdAt: number; caseId?: string; customerImages?: string[] }
interface DocInfo { name: string; size: number; updatedAt: number }
interface Category { key: string; label: string }
interface Draft { answer: string; keywords: string; images: string[]; category?: string }

const GENERAL = ''; // หมวดทั่วไป (ใช้ได้ทุกหมวด)

export default function LearningPage() {
  const [kb, setKb] = useState<KbEntry[]>([]);
  const [queue, setQueue] = useState<LearnItem[]>([]);
  const [docs, setDocs] = useState<DocInfo[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Record<string, Draft>>({});
  const [faq, setFaq] = useState<{ question: string; answer: string; keywords: string; category: string; images: string[] }>({ question: '', answer: '', keywords: '', category: GENERAL, images: [] });
  const [paste, setPaste] = useState({ name: '', content: '' });
  const [filter, setFilter] = useState<string | null>(null); // กรองฐานความรู้ตามหมวด (null = ทั้งหมด)
  const [lib, setLib] = useState<{ id: string; url: string; label: string; category: string }[]>([]); // คลังรูป
  const [pickFor, setPickFor] = useState<string | null>(null); // เปิดตัวเลือกรูปให้: 'faq' หรือ id คำถาม
  const [msg, setMsg] = useState('');
  const dOf = (id: string): Draft => draft[id] || { answer: '', keywords: '', images: [] };
  const catLabel = (key?: string) => (!key ? 'ทั่วไป' : cats.find((c) => c.key === key)?.label || key);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, rc, ri] = await Promise.all([
      fetch('/api/learning').then((x) => x.json()),
      fetch('/api/categories').then((x) => x.json()).catch(() => ({ categories: [] })),
      fetch('/api/images').then((x) => x.json()).catch(() => ({ items: [] })),
    ]);
    setKb(r.knowledge || []);
    setQueue(r.queue || []);
    setDocs(r.docs || []);
    setCats((rc.categories || []).map((c: Category) => ({ key: c.key, label: c.label })));
    setLib(ri.items || []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const pending = queue.filter((q) => q.status === 'pending');
  // index: นับ Q&A ต่อหมวด (รวมหมวดทั่วไป)
  const kbCount = (key: string) => kb.filter((e) => (e.category || '') === key).length;
  const shownKb = filter === null ? kb : kb.filter((e) => (e.category || '') === filter);

  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/learning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (!r.ok) { setMsg('❌ ' + (r.error || 'ผิดพลาด')); return false; }
    await load();
    return true;
  }

  async function teach(id: string, fallbackCat?: string) {
    const d = dOf(id);
    if (!d.answer.trim()) { setMsg('กรุณากรอกคำตอบก่อน'); return; }
    const category = d.category ?? (fallbackCat || GENERAL);
    if (await post({ action: 'answer', id, answer: d.answer, keywords: d.keywords, images: d.images, category })) {
      setMsg('✅ สอนแล้ว — บอทจะใช้คำตอบ (และรูป) นี้ตอบคำถามทำนองนี้ครั้งต่อไป');
    }
  }

  async function addFaq() {
    if (!faq.question.trim() || !faq.answer.trim()) { setMsg('กรอกคำถาม + คำตอบ'); return; }
    // ถ้าเลือกแท็บหมวดอยู่ → เพิ่มลงหมวดนั้น · ถ้า "ทั้งหมด" → ใช้หมวดจาก dropdown
    const category = filter !== null ? filter : faq.category;
    if (await post({ action: 'add_kb', question: faq.question, answer: faq.answer, keywords: faq.keywords, category, images: faq.images })) {
      setFaq({ question: '', answer: '', keywords: '', category: faq.category, images: [] });
      setMsg(`✅ เพิ่ม Q&A เข้าหมวด "${catLabel(category)}" แล้ว`);
    }
  }

  /** อ่านไฟล์รูป → data URL → อัปโหลด → คืน URL */
  async function uploadImage(file: File): Promise<string | null> {
    const dataUrl: string = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(file); });
    const r = await fetch('/api/learning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'upload_image', dataUrl }) }).then((x) => x.json());
    if (!r.ok) { setMsg('❌ อัปโหลดรูปไม่สำเร็จ: ' + (r.error || '')); return null; }
    return r.url as string;
  }
  async function pickDraftImages(id: string, files: FileList | null) {
    const urls: string[] = [];
    for (const f of Array.from(files || [])) { const u = await uploadImage(f); if (u) urls.push(u); }
    if (urls.length) setDraft((d) => ({ ...d, [id]: { ...dOf(id), images: [...dOf(id).images, ...urls] } }));
  }
  async function pickFaqImages(files: FileList | null) {
    const urls: string[] = [];
    for (const f of Array.from(files || [])) { const u = await uploadImage(f); if (u) urls.push(u); }
    if (urls.length) setFaq((f) => ({ ...f, images: [...f.images, ...urls] }));
  }
  // เลือกรูปจากคลัง → เพิ่มเข้าเป้าหมาย (faq หรือ คำถามในคิว)
  function addFromLib(url: string) {
    if (pickFor === 'faq') setFaq((f) => (f.images.includes(url) ? f : { ...f, images: [...f.images, url] }));
    else if (pickFor) setDraft((d) => { const cur = dOf(pickFor); return cur.images.includes(url) ? d : { ...d, [pickFor]: { ...cur, images: [...cur.images, url] } }; });
  }

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      const content = await f.text();
      await post({ action: 'upload_doc', name: f.name, content });
    }
    e.target.value = '';
    if (files.length) setMsg(`✅ อัปโหลด ${files.length} ไฟล์เข้าฐานความรู้แล้ว`);
  }
  async function uploadPaste() {
    if (!paste.content.trim()) { setMsg('วางเนื้อหาก่อน'); return; }
    if (await post({ action: 'upload_doc', name: paste.name || 'note.md', content: paste.content })) {
      setPaste({ name: '', content: '' }); setMsg('✅ บันทึกเอกสารเข้าฐานความรู้แล้ว');
    }
  }
  const fmtSize = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);

  return (
    <main className="max-w-4xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-1">🎓 สอน AI / ฐานความรู้</h1>
      <p className="text-sm text-slate-600 mb-4">
        บอท <b>ห้ามเดาคำตอบ</b> — โหมดจริงใช้ <b>RAG + Claude</b> อ่านจากฐานความรู้/เอกสารที่คุณอัปโหลดแล้วเรียบเรียงตอบ
        ถ้า<b>ไม่มีข้อมูล จะไม่ตอบ</b> แต่บันทึกคำถามไว้ที่นี่ให้คุณสอน แล้วบอทจะตอบได้ครั้งหน้า
      </p>
      {msg && <div className="mb-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{msg}</div>}

      {/* อัปโหลดเอกสารฐานความรู้ */}
      <section className="mb-8">
        <h2 className="font-semibold mb-2 flex items-center gap-2">
          📤 อัปโหลดเอกสารฐานความรู้
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">{docs.length} ไฟล์</span>
        </h2>
        <div className="bg-white rounded-xl p-4 shadow-sm border space-y-3">
          <label className="block">
            <span className="text-sm text-slate-600">เลือกไฟล์ (.md / .txt / .csv — เลือกหลายไฟล์ได้ อัปเพิ่มได้เรื่อย ๆ)</span>
            <input type="file" accept=".md,.txt,.csv" multiple onChange={onPickFile}
              className="block mt-1 text-sm file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white hover:file:bg-indigo-700" />
          </label>
          <div className="border-t pt-3">
            <div className="text-sm text-slate-600 mb-1">หรือวางข้อความ/ความรู้เป็นเอกสารใหม่</div>
            <input placeholder="ชื่อไฟล์ เช่น นโยบายรับประกัน.md" value={paste.name} onChange={(e) => setPaste({ ...paste, name: e.target.value })} className="w-full border rounded-lg p-2 text-sm mb-2" />
            <textarea placeholder="วางเนื้อหาความรู้ที่นี่… (เช่น เงื่อนไขรับประกัน, ขั้นตอนติดตั้ง, คำถามที่พบบ่อย)" value={paste.content} onChange={(e) => setPaste({ ...paste, content: e.target.value })} className="w-full border rounded-lg p-2 text-sm h-24" />
            <button onClick={uploadPaste} className="mt-2 bg-indigo-600 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-indigo-700">บันทึกเอกสาร</button>
          </div>
          {docs.length > 0 && (
            <div className="border-t pt-3 space-y-1">
              {docs.map((d) => (
                <div key={d.name} className="flex items-center justify-between text-sm">
                  <span>📄 {d.name} <span className="text-[11px] text-slate-400">({fmtSize(d.size)})</span></span>
                  <button onClick={() => post({ action: 'delete_doc', name: d.name })} className="text-rose-500 text-xs hover:underline">ลบ</button>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-400">หมายเหตุ: PDF ให้แปลงเป็นข้อความ/คัดลอกมาวางก่อน · บอทจะค้นจากเอกสารเหล่านี้ + Q&A ที่สอนไว้</p>
        </div>
      </section>

      {/* คิวคำถามที่ตอบไม่ได้ */}
      <section className="mb-8">
        <h2 className="font-semibold mb-2 flex items-center gap-2">
          ❓ คำถามรอสอน
          <span className={`text-xs px-2 py-0.5 rounded-full ${pending.length ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'}`}>{pending.length}</span>
        </h2>
        {loading ? <div className="text-sm text-slate-400">กำลังโหลด…</div>
          : pending.length === 0 ? <div className="text-sm text-slate-400 bg-white rounded-xl p-4 border">ไม่มีคำถามค้าง 🎉 บอทตอบได้หมด</div>
            : (
              <div className="space-y-3">
                {pending.map((q) => (
                  <div key={q.id} className="bg-white rounded-xl p-4 shadow-sm border border-rose-100">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-medium">“{q.question}”</div>
                      {q.count > 1 && <span className="text-[11px] shrink-0 bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full">ถามซ้ำ {q.count} ครั้ง</span>}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{q.category ? `หมวด: ${catLabel(q.category)} · ` : ''}{q.caseId ? `เคส ${q.caseId.slice(0, 6)}` : ''}</div>
                    {!!q.customerImages?.length && (
                      <div className="mt-2">
                        <div className="text-[11px] text-slate-500 mb-1">🖼️ รูปที่ลูกค้าส่งมา:</div>
                        <div className="flex flex-wrap gap-2">
                          {q.customerImages.map((u, i) => <img key={i} src={u} alt="" className="h-24 w-24 object-cover rounded-lg border" />)}
                        </div>
                      </div>
                    )}
                    <textarea
                      placeholder="พิมพ์คำตอบที่ถูกต้องให้บอทเรียนรู้…"
                      value={dOf(q.id).answer}
                      onChange={(e) => setDraft((d) => ({ ...d, [q.id]: { ...dOf(q.id), answer: e.target.value } }))}
                      className="w-full mt-2 border rounded-lg p-2 text-sm h-20"
                    />
                    <div className="flex gap-2 mt-2">
                      <input
                        placeholder="คีย์เวิร์ด (คั่นด้วย , — เว้นว่างได้)"
                        value={dOf(q.id).keywords}
                        onChange={(e) => setDraft((d) => ({ ...d, [q.id]: { ...dOf(q.id), keywords: e.target.value } }))}
                        className="flex-1 border rounded-lg p-2 text-xs"
                      />
                      <select
                        value={dOf(q.id).category ?? (q.category || GENERAL)}
                        onChange={(e) => setDraft((d) => ({ ...d, [q.id]: { ...dOf(q.id), category: e.target.value } }))}
                        className="w-44 border rounded-lg p-2 text-xs" title="หมวดสินค้าของคำตอบนี้"
                      >
                        <option value={GENERAL}>🌐 ทั่วไป (ทุกหมวด)</option>
                        {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                    </div>
                    <div className="mt-2">
                      <label className="text-xs text-indigo-600 cursor-pointer hover:underline">
                        📎 อัปโหลดรูป
                        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pickDraftImages(q.id, e.target.files); e.target.value = ''; }} />
                      </label>
                      <button onClick={() => setPickFor(q.id)} className="text-xs text-indigo-600 hover:underline ml-3">🖼️ เลือกจากคลัง</button>
                      {!!dOf(q.id).images.length && (
                        <div className="flex flex-wrap gap-2 mt-1">
                          {dOf(q.id).images.map((u, i) => (
                            <div key={i} className="relative">
                              <img src={u} alt="" className="h-16 w-16 object-cover rounded border" />
                              <button onClick={() => setDraft((d) => ({ ...d, [q.id]: { ...dOf(q.id), images: dOf(q.id).images.filter((_, j) => j !== i) } }))} className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full w-4 h-4 text-[10px] leading-none">×</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => teach(q.id, q.category)} className="bg-emerald-600 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-emerald-700">💡 บันทึก & สอน</button>
                      <button onClick={() => post({ action: 'dismiss', id: q.id })} className="text-slate-500 text-sm px-3 py-1.5 rounded-lg hover:bg-slate-100">ข้าม</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
      </section>

      {/* Q&A มาตรฐาน แยกตามหมวด (index + เพิ่ม + รายการ ในที่เดียว) */}
      <section>
        <h2 className="font-semibold mb-1 flex items-center gap-2">
          📚 Q&A มาตรฐาน (แยกหมวด)
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">{kb.length}</span>
        </h2>
        <p className="text-[12px] text-slate-500 mb-2">เลือก<b>หมวด</b>เพื่อดู/เพิ่ม Q&A ของหมวดนั้น · พอบอทรู้หมวดสินค้าที่ลูกค้าถาม จะดึงคำตอบจาก <b>หมวดนั้น + หมวดทั่วไป</b> มาตอบ (ตัวเลข = index จำนวน Q&A)</p>

        {/* index/แท็บหมวด — กดเพื่อเลือกหมวด (กรอง + เพิ่มลงหมวดนั้น) */}
        <div className="flex flex-wrap gap-2 mb-3">
          <button onClick={() => setFilter(null)} className={`text-xs px-3 py-1 rounded-full border ${filter === null ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>ทั้งหมด {kb.length}</button>
          <button onClick={() => setFilter(GENERAL)} className={`text-xs px-3 py-1 rounded-full border ${filter === GENERAL ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>🌐 ทั่วไป {kbCount(GENERAL)}</button>
          {cats.map((c) => (
            <button key={c.key} onClick={() => setFilter(c.key)} className={`text-xs px-3 py-1 rounded-full border ${filter === c.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>{c.label} {kbCount(c.key)}</button>
          ))}
        </div>

        {/* ฟอร์มเพิ่ม Q&A — ผูกกับหมวดที่เลือกอยู่ */}
        <div className="bg-white rounded-xl p-4 shadow-sm border space-y-2 mb-4">
          <div className="text-sm font-semibold flex items-center gap-2">
            ➕ เพิ่ม Q&A
            {filter !== null
              ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">ลงหมวด: {filter === GENERAL ? '🌐 ทั่วไป' : catLabel(filter)}</span>
              : <span className="text-[11px] text-slate-400">(เลือกหมวดจาก dropdown ด้านล่าง หรือกดแท็บหมวดด้านบน)</span>}
          </div>
          <input placeholder="คำถาม เช่น รับประกันกี่ปี" value={faq.question} onChange={(e) => setFaq({ ...faq, question: e.target.value })} className="w-full border rounded-lg p-2 text-sm" />
          <textarea placeholder="คำตอบ" value={faq.answer} onChange={(e) => setFaq({ ...faq, answer: e.target.value })} className="w-full border rounded-lg p-2 text-sm h-20" />
          <div className="flex gap-2">
            <input placeholder="คีย์เวิร์ด (คั่นด้วย , — เว้นว่างได้)" value={faq.keywords} onChange={(e) => setFaq({ ...faq, keywords: e.target.value })} className="flex-1 border rounded-lg p-2 text-xs" />
            {filter === null && (
              <select value={faq.category} onChange={(e) => setFaq({ ...faq, category: e.target.value })} className="w-48 border rounded-lg p-2 text-xs" title="หมวดสินค้าที่ใช้คำตอบนี้">
                <option value={GENERAL}>🌐 ทั่วไป (ทุกหมวด)</option>
                {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            )}
          </div>
          <div>
            <label className="text-xs text-indigo-600 cursor-pointer hover:underline">
              📎 อัปโหลดรูป
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pickFaqImages(e.target.files); e.target.value = ''; }} />
            </label>
            <button onClick={() => setPickFor('faq')} className="text-xs text-indigo-600 hover:underline ml-3">🖼️ เลือกจากคลัง</button>
            {!!faq.images.length && (
              <div className="flex flex-wrap gap-2 mt-1">
                {faq.images.map((u, i) => (
                  <div key={i} className="relative">
                    <img src={u} alt="" className="h-16 w-16 object-cover rounded border" />
                    <button onClick={() => setFaq((f) => ({ ...f, images: f.images.filter((_, j) => j !== i) }))} className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full w-4 h-4 text-[10px] leading-none">×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button onClick={addFaq} className="bg-indigo-600 text-white text-sm px-4 py-1.5 rounded-lg hover:bg-indigo-700">เพิ่ม Q&A</button>
        </div>

        {/* รายการ Q&A ของหมวดที่เลือก */}
        {shownKb.length === 0 ? <div className="text-sm text-slate-400 bg-white rounded-xl p-4 border">{kb.length === 0 ? 'ยังไม่มี Q&A — เพิ่มด้านบน หรือสอนจากคำถามที่ลูกค้าถาม' : 'หมวดนี้ยังไม่มี Q&A — เพิ่มด้านบนได้เลย'}</div>
          : (
            <div className="space-y-2">
              {shownKb.map((e) => (
                <div key={e.id} className="bg-white rounded-xl p-4 shadow-sm border">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${e.category ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>{e.category ? catLabel(e.category) : '🌐 ทั่วไป'}</span>
                  </div>
                  <div className="text-sm font-medium">Q: {e.question}</div>
                  <div className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">A: {e.answer}</div>
                  {!!e.images?.length && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {e.images.map((u, i) => <img key={i} src={u} alt="" className="h-20 w-20 object-cover rounded-lg border" />)}
                    </div>
                  )}
                  <div className="flex items-center justify-between mt-2">
                    <div className="text-[11px] text-slate-400">คีย์เวิร์ด: {e.keywords.join(', ') || '-'}</div>
                    <button onClick={() => post({ action: 'delete_kb', id: e.id })} className="text-rose-500 text-xs hover:underline">ลบ</button>
                  </div>
                </div>
              ))}
            </div>
          )}
      </section>

      {/* ตัวเลือกรูปจากคลัง */}
      {pickFor !== null && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setPickFor(null)}>
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-auto p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">🖼️ เลือกรูปจากคลัง <span className="text-xs text-slate-400">(กดรูปเพื่อแนบ · เลือกได้หลายรูป)</span></h3>
              <button onClick={() => setPickFor(null)} className="text-sm bg-slate-200 hover:bg-slate-300 rounded-lg px-3 py-1">เสร็จ</button>
            </div>
            {lib.length === 0 ? (
              <div className="text-sm text-slate-400 text-center py-8">ยังไม่มีรูปในคลัง — ไปเพิ่มที่หน้า <b>คลังรูปภาพ</b> ก่อนครับ</div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {lib.map((im) => (
                  <button key={im.id} onClick={() => addFromLib(im.url)} title={im.label} className="border rounded-lg overflow-hidden hover:ring-2 ring-indigo-400">
                    <img src={im.url} alt={im.label} className="w-full h-20 object-cover bg-slate-100" />
                    <div className="text-[10px] truncate px-1 py-0.5 text-slate-500">{im.label || catLabel(im.category)}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
