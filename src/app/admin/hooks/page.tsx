'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

export default function HooksAdmin() {
  const [hooks, setHooks] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/hooks', { cache: 'no-store' }).then((x) => x.json());
    setHooks(r.hooks || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function call(body: Record<string, unknown>) {
    setBusy(true);
    const r = await fetch('/api/hooks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (r.ok) setHooks(r.hooks);
    setBusy(false);
  }
  const add = async () => { if (!text.trim()) return; await call({ action: 'add', text }); setText(''); };

  return (
    <main className="max-w-3xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับหน้าเคส</Link>
      <h1 className="text-xl font-bold mt-2">⚙️ จัดการข้อความ HOOK</h1>
      <p className="text-sm text-slate-600 mb-4">ข้อความทักทายแรกที่บอทใช้ตอนลูกค้าทักเข้ามา (ก่อนแสดงปุ่มเลือกหมวด) — เพิ่ม/ลบได้เอง มีผลทันทีทั้งโหมดทดสอบและใช้งานจริง</p>

      {/* เพิ่มใหม่ */}
      <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <div className="text-sm font-semibold mb-2">➕ เพิ่มข้อความ HOOK</div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="เช่น สวัสดีครับ สนใจรั้วแบบไหนครับ ทางผมจะแนะนำให้ครับ"
          className="border rounded w-full px-3 py-2 text-sm"
        />
        <div className="flex justify-between items-center mt-2">
          <span className="text-[11px] text-slate-400">กฎ: ทักทาย + ชวนเลือกหมวด · ห้ามถามข้อมูล/ราคา (ปุ่มหมวดระบบใส่ให้เอง)</span>
          <button disabled={busy || !text.trim()} onClick={add} className="bg-emerald-600 text-white rounded px-4 py-1.5 text-sm disabled:opacity-50">เพิ่ม</button>
        </div>
      </section>

      {/* รายการ */}
      <section className="bg-white rounded-xl p-4 shadow-sm">
        <div className="text-sm font-semibold mb-2">รายการปัจจุบัน ({hooks.length})</div>
        {hooks.length === 0 && <div className="text-slate-400 text-sm py-4 text-center">ยังไม่มีข้อความ HOOK</div>}
        <ul className="space-y-2">
          {hooks.map((h, i) => (
            <li key={i} className="flex items-start gap-2 border rounded-lg p-2">
              <span className="text-xs text-slate-400 mt-0.5 w-5 shrink-0">{i + 1}</span>
              <span className="text-sm flex-1 whitespace-pre-wrap">{h}</span>
              <button disabled={busy} onClick={() => call({ action: 'remove', index: i })} className="text-red-500 text-xs hover:underline shrink-0">ลบ</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
