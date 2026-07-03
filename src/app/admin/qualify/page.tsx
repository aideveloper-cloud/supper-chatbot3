'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

type Step = { id: string; field: string; question: string; options: string[]; required: boolean; showIf?: { field: string; equals: string } };
type Cat = { key: string; label: string; priceable: boolean; steps: Step[]; isCustom: boolean };

export default function QualifyAdmin() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [draft, setDraft] = useState<Record<string, Step[]>>({});
  const [saved, setSaved] = useState<string>('');

  const load = useCallback(async () => {
    const r = await fetch('/api/qualify', { cache: 'no-store' }).then((x) => x.json());
    setCats(r.categories || []);
    const d: Record<string, Step[]> = {};
    (r.categories || []).forEach((c: Cat) => (d[c.key] = JSON.parse(JSON.stringify(c.steps))));
    setDraft(d);
  }, []);
  useEffect(() => { load(); }, [load]);

  const upd = (key: string, steps: Step[]) => setDraft((d) => ({ ...d, [key]: steps }));
  const editStep = (key: string, i: number, patch: Partial<Step>) => {
    const steps = [...draft[key]]; steps[i] = { ...steps[i], ...patch }; upd(key, steps);
  };
  const addStep = (key: string) => upd(key, [...(draft[key] || []), { id: 'new' + Date.now(), field: '', question: '', options: [], required: true }]);
  const delStep = (key: string, i: number) => upd(key, draft[key].filter((_, j) => j !== i));
  const move = (key: string, i: number, dir: number) => {
    const steps = [...draft[key]]; const j = i + dir; if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j], steps[i]]; upd(key, steps);
  };

  async function save(key: string) {
    await fetch('/api/qualify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set_qualify', key, steps: draft[key] }) });
    setSaved(key); setTimeout(() => setSaved(''), 1500); load();
  }
  async function reset(key: string) {
    if (!confirm('คืนค่า flow เริ่มต้นของหมวดนี้?')) return;
    await fetch('/api/qualify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset', key }) });
    load();
  }

  return (
    <main className="max-w-4xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับหน้าเคส</Link>
      <h1 className="text-xl font-bold mt-2">📋 จัดการ QUALIFY flow (ชุดคำถามเก็บข้อมูล)</h1>
      <p className="text-sm text-slate-600 mb-4">บอทจะถามทีละข้อตามลำดับ · ตั้ง "ถามเฉพาะเมื่อ" เพื่อแยกเงื่อนไข (เช่น ถามจังหวัดเฉพาะเมื่อเลือก "ติดตั้ง") · แก้/เพิ่ม/ลบ/สลับลำดับได้ มีผลทันที</p>

      <div className="space-y-4">
        {cats.map((c) => (
          <section key={c.key} className="bg-white rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="font-semibold">{c.label} <span className="text-[11px] text-slate-400 font-normal">{c.priceable ? '(คิดราคาได้)' : '(รอประเมินราคา)'} {c.isCustom ? '· ปรับเอง' : '· ค่าเริ่มต้น'}</span></div>
              <div className="flex gap-2 items-center">
                {saved === c.key && <span className="text-emerald-600 text-xs">✓ บันทึกแล้ว</span>}
                <button onClick={() => reset(c.key)} className="text-slate-400 text-xs hover:underline">คืนค่าเริ่มต้น</button>
                <button onClick={() => save(c.key)} className="bg-emerald-600 text-white rounded px-3 py-1 text-xs">บันทึก</button>
              </div>
            </div>

            <div className="space-y-2">
              {(draft[c.key] || []).map((s, i) => (
                <div key={c.key + ':' + i} className="border rounded-lg p-2 bg-slate-50">
                  <div className="flex items-center gap-1 mb-1">
                    <span className="text-xs text-slate-400 w-5">{i + 1}</span>
                    <input value={s.question} onChange={(e) => editStep(c.key, i, { question: e.target.value })} placeholder="ข้อความคำถาม (โทนผู้ชาย ลงท้ายครับ)" className="border rounded px-2 py-1 text-sm flex-1" />
                    <button onClick={() => move(c.key, i, -1)} className="text-slate-400 px-1 text-xs">↑</button>
                    <button onClick={() => move(c.key, i, 1)} className="text-slate-400 px-1 text-xs">↓</button>
                    <button onClick={() => delStep(c.key, i)} className="text-red-500 px-1 text-xs">ลบ</button>
                  </div>
                  <div className="flex flex-wrap gap-2 items-center pl-6 text-xs text-slate-500">
                    <label>ฟิลด์: <input value={s.field} onChange={(e) => editStep(c.key, i, { field: e.target.value })} placeholder="เช่น height" className="border rounded px-1 py-0.5 w-24 text-slate-700" /></label>
                    <label>ปุ่มตัวเลือก: <input value={s.options.join(', ')} onChange={(e) => editStep(c.key, i, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="ติดตั้ง, ไม่ติดตั้ง" className="border rounded px-1 py-0.5 w-40 text-slate-700" /></label>
                    <label className="flex items-center gap-1">ถามเฉพาะเมื่อ
                      <input value={s.showIf?.field || ''} onChange={(e) => editStep(c.key, i, { showIf: e.target.value ? { field: e.target.value, equals: s.showIf?.equals || '' } : undefined })} placeholder="install" className="border rounded px-1 py-0.5 w-20 text-slate-700" />
                      =
                      <input value={s.showIf?.equals || ''} onChange={(e) => editStep(c.key, i, { showIf: { field: s.showIf?.field || '', equals: e.target.value } })} placeholder="ติดตั้ง" className="border rounded px-1 py-0.5 w-20 text-slate-700" />
                    </label>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={() => addStep(c.key)} className="mt-2 text-emerald-700 text-xs hover:underline">+ เพิ่มคำถาม</button>
          </section>
        ))}
      </div>
      <p className="text-[11px] text-slate-400 mt-4">ฟิลด์พิเศษที่ระบบเข้าใจ: <code>quantity</code> (จำนวนเมตร→คิดราคา), <code>province</code>, <code>contact</code> (ดึงชื่อ+เบอร์), <code>name</code> · ฟิลด์อื่นเก็บเป็นข้อมูลประกอบให้แอดมิน</p>
    </main>
  );
}
