'use client';
import { useEffect, useState, useCallback } from 'react';

interface ImageItem { id: string; url: string; label: string; category: string; createdAt: number }
interface Category { key: string; label: string }

export default function ImageLibrary() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [msg, setMsg] = useState('');
  const catLabel = (k: string) => (!k ? '🌐 ทั่วไป' : cats.find((c) => c.key === k)?.label || k);

  const load = useCallback(async () => {
    const [r, rc] = await Promise.all([
      fetch('/api/images', { cache: 'no-store' }).then((x) => x.json()),
      fetch('/api/categories').then((x) => x.json()).catch(() => ({ categories: [] })),
    ]);
    setItems(r.items || []);
    setCats((rc.categories || []).map((c: Category) => ({ key: c.key, label: c.label })));
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2200); };
  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/images', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (!r.ok) { flash('❌ ' + (r.error || 'ผิดพลาด')); return false; }
    await load(); return true;
  }
  const defaultCat = filter || '';

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      const dataUrl: string = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(f); });
      await post({ action: 'add', dataUrl, label: f.name.replace(/\.[^.]+$/, ''), category: defaultCat });
    }
    e.target.value = '';
    if (files.length) flash(`✅ อัปโหลด ${files.length} รูปเข้าคลังแล้ว`);
  }
  async function addUrl() {
    if (!/^https?:\/\//.test(urlInput)) { flash('ใส่ URL รูป (https://...)'); return; }
    if (await post({ action: 'add', url: urlInput, category: defaultCat })) { setUrlInput(''); flash('✅ เพิ่มรูปจาก URL แล้ว'); }
  }

  const shown = filter === null ? items : items.filter((i) => (i.category || '') === filter);
  const count = (k: string) => items.filter((i) => (i.category || '') === k).length;

  return (
    <main className="max-w-4xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-1">🖼️ คลังรูปภาพ</h1>
      <p className="text-sm text-slate-600 mb-3">เก็บรูปไว้ที่เดียว แล้วเลือกไปแนบ Q&A / ใช้ตอบลูกค้าตอน "ขอรูป" (จัดตามหมวดสินค้า)</p>
      {msg && <div className="mb-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{msg}</div>}

      {/* อัปโหลด */}
      <section className="bg-white rounded-xl p-4 shadow-sm border mb-4 space-y-2">
        <div className="text-sm font-semibold">⬆️ เพิ่มรูปเข้าคลัง {filter ? <span className="text-xs text-indigo-600">(หมวด: {catLabel(filter)})</span> : <span className="text-xs text-slate-400">(หมวด: ทั่วไป — เลือกแท็บหมวดก่อนเพื่อจัดหมวด)</span>}</div>
        <label className="inline-block bg-indigo-600 text-white text-sm rounded-lg px-4 py-2 cursor-pointer hover:bg-indigo-700">
          เลือกรูป (อัปได้หลายไฟล์)
          <input type="file" accept="image/*" multiple className="hidden" onChange={onUpload} />
        </label>
        <div className="flex gap-2 pt-1">
          <input placeholder="หรือวาง URL รูป (https://...)" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="flex-1 border rounded-lg p-2 text-sm" />
          <button onClick={addUrl} className="bg-slate-200 hover:bg-slate-300 text-sm rounded-lg px-4">เพิ่ม URL</button>
        </div>
      </section>

      {/* แท็บหมวด */}
      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={() => setFilter(null)} className={`text-xs px-3 py-1 rounded-full border ${filter === null ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>ทั้งหมด {items.length}</button>
        <button onClick={() => setFilter('')} className={`text-xs px-3 py-1 rounded-full border ${filter === '' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>🌐 ทั่วไป {count('')}</button>
        {cats.map((c) => (
          <button key={c.key} onClick={() => setFilter(c.key)} className={`text-xs px-3 py-1 rounded-full border ${filter === c.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>{c.label} {count(c.key)}</button>
        ))}
      </div>

      {/* แกลเลอรี */}
      {shown.length === 0 ? <div className="text-sm text-slate-400 bg-white rounded-xl p-6 border text-center">ยังไม่มีรูปในหมวดนี้ — อัปโหลดด้านบน</div> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {shown.map((it) => (
            <div key={it.id} className="bg-white rounded-xl border shadow-sm overflow-hidden">
              <img src={it.url} alt={it.label} className="w-full h-32 object-cover bg-slate-100" />
              <div className="p-2 space-y-1">
                <input defaultValue={it.label} placeholder="ชื่อ/คำอธิบายรูป" onBlur={(e) => { if (e.target.value !== it.label) post({ action: 'update', id: it.id, label: e.target.value, category: it.category }); }} className="w-full border rounded p-1 text-xs" />
                <div className="flex items-center gap-1">
                  <select value={it.category || ''} onChange={(e) => post({ action: 'update', id: it.id, label: it.label, category: e.target.value })} className="flex-1 border rounded p-1 text-[11px]">
                    <option value="">🌐 ทั่วไป</option>
                    {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                  <button onClick={() => { if (confirm('ลบรูปนี้ออกจากคลัง?')) post({ action: 'delete', id: it.id }); }} className="text-rose-500 text-xs px-1">ลบ</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
