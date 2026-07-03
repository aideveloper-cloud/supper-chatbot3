'use client';
import { useEffect, useState, useCallback, useRef } from 'react';

type BomFile = { name: string; content: string; parsed: { code: string; lines: number }[] };
type RuleFile = { name: string; content: string };
type Logic = { key: string; label: string; hint: string; content: string };

export default function BomAdmin() {
  const [files, setFiles] = useState<BomFile[]>([]);
  const [rules, setRules] = useState<RuleFile[]>([]);
  const [logic, setLogic] = useState<Logic[]>([]);
  const [tab, setTab] = useState<string>('net');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [showAdv, setShowAdv] = useState(false);
  const [msg, setMsg] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const logicInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/bom', { cache: 'no-store' }).then((x) => x.json());
    setFiles(r.files || []); setRules(r.rules || []); setLogic(r.logic || []);
    const d: Record<string, string> = {};
    (r.files || []).forEach((f: BomFile) => (d['f:' + f.name] = f.content));
    (r.rules || []).forEach((f: RuleFile) => (d['r:' + f.name] = f.content));
    (r.logic || []).forEach((l: Logic) => (d['l:' + l.key] = l.content));
    setDraft(d);
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 1800); };
  const post = (body: Record<string, unknown>) => fetch('/api/bom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  async function saveLogic(key: string) { await post({ action: 'save_logic', key, content: draft['l:' + key] || '' }); flash('บันทึก logic หมวดนี้แล้ว'); load(); }
  async function onUploadLogic(e: React.ChangeEvent<HTMLInputElement>, key: string) {
    const f = e.target.files?.[0]; if (!f) return;
    if (!f.name.endsWith('.md')) { flash('อัปโหลดได้เฉพาะไฟล์ .md'); return; }
    const content = await f.text();
    setDraft((d) => ({ ...d, ['l:' + key]: content }));
    await post({ action: 'save_logic', key, content });
    if (logicInput.current) logicInput.current.value = '';
    flash('อัปโหลด logic หมวดนี้แล้ว'); load();
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    if (!f.name.endsWith('.md')) { flash('อัปโหลดได้เฉพาะไฟล์ .md'); return; }
    const content = await f.text();
    await post({ action: 'save', name: f.name, content });
    if (fileInput.current) fileInput.current.value = '';
    flash('อัปโหลด ' + f.name + ' แล้ว'); load();
  }
  async function saveFile(name: string) { await post({ action: 'save', name, content: draft['f:' + name] }); flash('บันทึก ' + name); load(); }
  async function delFile(name: string) { if (!confirm('ลบไฟล์ ' + name + '?')) return; await post({ action: 'delete', name }); flash('ลบแล้ว'); load(); }
  async function saveRule(name: string) { await post({ action: 'save_rule', name, content: draft['r:' + name] }); flash('บันทึกกฎ ' + name); load(); }

  const active = logic.find((l) => l.key === tab);

  return (
    <main className="max-w-4xl mx-auto p-5">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-bold">🧱 BOM Process — สูตรคำนวณต่อหมวด</h1>
        {msg && <span className="text-emerald-600 text-sm">{msg}</span>}
      </div>
      <p className="text-sm text-slate-600 mb-4">เลือกหมวดเพื่อดู/แก้ <b>วิธีคำนวณวัสดุ-จำนวน</b> ของหมวดนั้น (อัปโหลด/แก้ .md ได้) · ระบบอ่านสดทุกครั้ง</p>

      {/* แท็บ 3 หมวด */}
      <div className="flex flex-wrap gap-2 mb-3">
        {logic.map((l) => (
          <button key={l.key} onClick={() => setTab(l.key)} className={`text-sm px-4 py-1.5 rounded-full border ${tab === l.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
            {l.label} {l.content ? '✓' : '∅'}
          </button>
        ))}
      </div>

      {/* logic ของหมวดที่เลือก */}
      {active && (
        <section className="bg-white rounded-xl p-4 shadow-sm mb-6">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="font-semibold">{active.label}</div>
              <div className="text-[11px] text-slate-500">{active.hint}</div>
            </div>
            <div className="flex gap-2">
              <label className="bg-slate-200 hover:bg-slate-300 rounded px-3 py-1.5 text-xs cursor-pointer">
                ⬆️ อัปโหลด .md
                <input ref={logicInput} type="file" accept=".md,text/markdown" onChange={(e) => onUploadLogic(e, active.key)} className="hidden" />
              </label>
              <button onClick={() => saveLogic(active.key)} className="bg-emerald-600 text-white rounded px-4 py-1.5 text-xs">บันทึก</button>
            </div>
          </div>
          <textarea
            value={draft['l:' + active.key] ?? ''}
            onChange={(e) => setDraft({ ...draft, ['l:' + active.key]: e.target.value })}
            rows={Math.min(28, (draft['l:' + active.key]?.split('\n').length || 6) + 1)}
            placeholder={`ยังไม่มี logic หมวด "${active.label}" — อัปโหลดไฟล์ .md หรือพิมพ์ที่นี่`}
            className="w-full border rounded p-2 text-xs font-mono" spellCheck={false}
          />
        </section>
      )}

      {/* ขั้นสูง: ไฟล์ BOM ต่อสินค้า + กฎ */}
      <button onClick={() => setShowAdv((v) => !v)} className="text-sm text-indigo-600 hover:underline mb-2">{showAdv ? '▼' : '▶'} ขั้นสูง: ไฟล์ BOM ต่อสินค้า + กฎ ({files.length} ไฟล์)</button>
      {showAdv && (
        <div>
          <section className="bg-white rounded-xl p-4 shadow-sm mb-4 flex flex-wrap items-center gap-3">
            <label className="bg-emerald-600 text-white rounded px-4 py-2 text-sm cursor-pointer">
              ⬆️ อัปโหลดไฟล์ BOM (.md)
              <input ref={fileInput} type="file" accept=".md,text/markdown" onChange={onUpload} className="hidden" />
            </label>
            <span className="text-[11px] text-slate-400">รูปแบบ: | วัสดุ | จำนวนต่อหน่วย | หน่วย | ราคาทุน | (อ่าน <code>## รหัสสินค้า</code> มาทับ BOM ใน catalog)</span>
          </section>
          <section className="space-y-3">
            {files.length === 0 && <div className="text-slate-400 text-sm text-center py-6 bg-white rounded-xl">ยังไม่มีไฟล์ BOM ต่อสินค้า</div>}
            {files.map((f) => (
              <div key={f.name} className="bg-white rounded-xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-sm">📄 {f.name} <span className="text-[11px] text-slate-400 font-normal">นิยาม: {f.parsed.map((p) => `${p.code}(${p.lines})`).join(', ') || '— (ไม่พบตาราง)'}</span></div>
                  <div className="flex gap-2">
                    <button onClick={() => saveFile(f.name)} className="bg-emerald-600 text-white rounded px-3 py-1 text-xs">บันทึก</button>
                    <button onClick={() => delFile(f.name)} className="text-red-500 text-xs hover:underline">ลบ</button>
                  </div>
                </div>
                <textarea value={draft['f:' + f.name] ?? ''} onChange={(e) => setDraft({ ...draft, ['f:' + f.name]: e.target.value })} rows={Math.min(20, (draft['f:' + f.name]?.split('\n').length || 4) + 1)} className="w-full border rounded p-2 text-xs font-mono" spellCheck={false} />
              </div>
            ))}
          </section>
          <h2 className="text-sm font-bold mt-6 mb-2">⚙️ กฎ BOM (แก้ได้)</h2>
          <section className="space-y-3">
            {rules.map((f) => (
              <div key={f.name} className="bg-white rounded-xl p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-semibold text-sm">{f.name === 'bom-evaluation' ? '🤔 bom-evaluation.md (ตัดสินว่าต้องแตก BOM ไหม)' : '🧮 bom-rules.md (วิธีคิดราคา)'}</div>
                  <button onClick={() => saveRule(f.name)} className="bg-emerald-600 text-white rounded px-3 py-1 text-xs">บันทึก</button>
                </div>
                <textarea value={draft['r:' + f.name] ?? ''} onChange={(e) => setDraft({ ...draft, ['r:' + f.name]: e.target.value })} rows={Math.min(18, (draft['r:' + f.name]?.split('\n').length || 4) + 1)} className="w-full border rounded p-2 text-xs font-mono" spellCheck={false} />
              </div>
            ))}
          </section>
        </div>
      )}
    </main>
  );
}
