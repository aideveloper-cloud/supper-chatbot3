'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

type Category = { key: string; label: string; keywords: string[]; productCodes: string[] };

export default function CategoriesAdmin() {
  const [cats, setCats] = useState<Category[]>([]);
  const [newCat, setNewCat] = useState('');
  const [kwInput, setKwInput] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/categories', { cache: 'no-store' }).then((x) => x.json());
    setCats(r.categories || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    const r = await fetch('/api/categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (r.ok) setCats(r.categories);
    setBusy(false);
  }

  return (
    <main className="max-w-3xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับหน้าเคส</Link>
      <h1 className="text-xl font-bold mt-2">🗂 จัดการหมวดสินค้า (ปุ่ม CHOICE)</h1>
      <p className="text-sm text-slate-600 mb-4">ปุ่มหมวดที่ลูกค้าเห็นหลังทักเข้ามา · ลูกค้าพิมพ์ "คีย์เวิร์ด" คำไหนในหมวด ก็จัดเข้าหมวดนั้นอัตโนมัติ · เพิ่ม/แก้/ลบได้ มีผลทันที</p>

      {/* เพิ่มหมวดใหม่ */}
      <section className="bg-white rounded-xl p-4 shadow-sm mb-4 flex gap-2">
        <input value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && newCat.trim() && (call({ action: 'add_category', label: newCat }), setNewCat(''))} placeholder="ชื่อหมวดใหม่ เช่น ประตู, รั้วตะแกรงเหล็ก" className="border rounded px-3 py-2 text-sm flex-1" />
        <button disabled={busy || !newCat.trim()} onClick={() => { call({ action: 'add_category', label: newCat }); setNewCat(''); }} className="bg-emerald-600 text-white rounded px-4 text-sm disabled:opacity-50">+ เพิ่มหมวด</button>
      </section>

      {/* รายการหมวด */}
      <div className="space-y-3">
        {cats.map((c) => (
          <section key={c.key} className="bg-white rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <input
                defaultValue={c.label}
                onBlur={(e) => e.target.value.trim() && e.target.value !== c.label && call({ action: 'rename_category', key: c.key, label: e.target.value })}
                className="font-semibold text-base border-b border-transparent hover:border-slate-300 focus:border-emerald-500 outline-none"
              />
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">{c.productCodes.length ? `→ สินค้า: ${c.productCodes.join(', ')}` : 'ไม่ผูกสินค้า → รอประเมินราคา'}</span>
                <button disabled={busy} onClick={() => confirm(`ลบหมวด "${c.label}"?`) && call({ action: 'remove_category', key: c.key })} className="text-red-500 text-xs hover:underline">ลบหมวด</button>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 mb-1">คีย์เวิร์ด (ลูกค้าพิมพ์คำเหล่านี้ → เข้าหมวดนี้):</div>
            <div className="flex flex-wrap gap-1 items-center">
              {c.keywords.map((k) => (
                <span key={k} className="bg-slate-100 rounded-full pl-2.5 pr-1 py-0.5 text-xs flex items-center gap-1">
                  {k}
                  <button disabled={busy} onClick={() => call({ action: 'remove_keyword', key: c.key, keyword: k })} className="text-slate-400 hover:text-red-500 w-4">×</button>
                </span>
              ))}
              <input
                value={kwInput[c.key] || ''}
                onChange={(e) => setKwInput({ ...kwInput, [c.key]: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter' && (kwInput[c.key] || '').trim()) { call({ action: 'add_keyword', key: c.key, keyword: kwInput[c.key] }); setKwInput({ ...kwInput, [c.key]: '' }); } }}
                placeholder="+ เพิ่มคีย์เวิร์ด แล้วกด Enter"
                className="border rounded-full px-3 py-0.5 text-xs w-52"
              />
            </div>
          </section>
        ))}
        {cats.length === 0 && <div className="text-slate-400 text-sm text-center py-8">ยังไม่มีหมวด — เพิ่มด้านบน</div>}
      </div>

      <p className="text-[11px] text-slate-400 mt-4">หมายเหตุ: การผูกหมวดกับสินค้า (เพื่อคิดราคา BOM) ตั้งใน <code>data/approved-products.json</code> · หมวดที่ไม่ผูกสินค้า (เช่น ประตู) จะเข้าคิว "รอประเมินราคา" โดยทีมงานอัตโนมัติ</p>
    </main>
  );
}
