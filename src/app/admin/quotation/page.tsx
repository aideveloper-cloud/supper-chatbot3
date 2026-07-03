'use client';
import { useEffect, useState, useCallback } from 'react';
import { renderQuote, DEFAULT_QUOTE_TEMPLATE, type QuoteTemplate, type QuoteItem } from '@/lib/quote-render';

type Row = { name: string; qty: string; unit: string; price: string };

export default function QuotationPage() {
  const [tpl, setTpl] = useState<QuoteTemplate>(DEFAULT_QUOTE_TEMPLATE);
  const [rows, setRows] = useState<Row[]>([
    { name: 'รั้วตะแกรงเหล็ก V Shape สูง 1.5 ม.', qty: '40', unit: 'เมตร', price: '850' },
    { name: 'ค่าติดตั้ง', qty: '40', unit: 'เมตร', price: '150' },
  ]);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const r = await fetch('/api/quotation', { cache: 'no-store' }).then((x) => x.json());
    if (r.template) setTpl(r.template);
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 1800); };
  const set = (k: keyof QuoteTemplate, v: string) => setTpl((t) => ({ ...t, [k]: v }));

  async function save() {
    const r = await fetch('/api/quotation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save', template: tpl }) }).then((x) => x.json());
    if (r.ok) { setTpl(r.template); flash('✅ บันทึกแม่แบบแล้ว — บอทจะใช้รูปแบบนี้ส่งใบเสนอราคา'); }
  }
  async function reset() {
    if (!confirm('คืนค่าแม่แบบเริ่มต้น?')) return;
    const r = await fetch('/api/quotation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reset' }) }).then((x) => x.json());
    if (r.ok) { setTpl(r.template); flash('คืนค่าเริ่มต้นแล้ว'); }
  }

  const items: QuoteItem[] = rows.map((r) => ({ name: r.name, qty: Number(r.qty) || 0, unit: r.unit, price: Number(r.price) || 0 }));
  const total = items.reduce((s, it) => s + it.qty * it.price, 0);
  const preview = renderQuote(tpl, items, total);

  function addRow() { setRows((r) => [...r, { name: '', qty: '', unit: 'เมตร', price: '' }]); }
  function delRow(i: number) { setRows((r) => r.filter((_, j) => j !== i)); }
  function setRow(i: number, k: keyof Row, v: string) { setRows((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row))); }
  async function copy() { try { await navigator.clipboard.writeText(preview); flash('📋 คัดลอกข้อความแล้ว'); } catch { flash('คัดลอกไม่สำเร็จ'); } }

  const field = (k: keyof QuoteTemplate, label: string, hint: string, h = 'h-16') => (
    <div>
      <div className="text-xs font-medium text-slate-600">{label} <span className="text-slate-400">{hint}</span></div>
      <textarea value={tpl[k]} onChange={(e) => set(k, e.target.value)} className={`w-full border rounded-lg p-2 text-sm mt-1 ${h}`} spellCheck={false} />
    </div>
  );

  return (
    <main className="max-w-4xl mx-auto p-5">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-bold">📄 ออกใบเสนอราคา</h1>
        {msg && <span className="text-emerald-600 text-sm">{msg}</span>}
      </div>
      <p className="text-sm text-slate-600 mb-4">แก้ <b>แม่แบบข้อความ</b> ที่บอทใช้ส่งสรุปราคา + ตัวช่วยทดลองสร้างใบเสนอราคาแบบ <b>text</b> (PNG / อัปโหลด — เร็วๆ นี้)</p>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* แม่แบบ */}
        <section className="bg-white rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm">📝 แม่แบบข้อความ</h2>
            <div className="flex gap-2">
              <button onClick={save} className="bg-emerald-600 text-white rounded px-3 py-1 text-xs">บันทึก</button>
              <button onClick={reset} className="text-slate-500 text-xs hover:underline">คืนค่าเริ่มต้น</button>
            </div>
          </div>
          {field('header', 'ส่วนหัว', '')}
          {field('itemFormat', 'รูปแบบบรรทัดรายการ', '{name} {qty} {unit} {price} {lineTotal}', 'h-12')}
          {field('totalFormat', 'บรรทัดยอดรวม', '{total}', 'h-12')}
          {field('footer', 'ส่วนท้าย', '')}
          <p className="text-[11px] text-slate-400">ตัวแปร: <code>{'{name}'}</code> ชื่อรายการ · <code>{'{qty}'}</code> จำนวน · <code>{'{unit}'}</code> หน่วย · <code>{'{price}'}</code> ราคา/หน่วย · <code>{'{lineTotal}'}</code> รวมรายการ · <code>{'{total}'}</code> ยอดรวม</p>
        </section>

        {/* ตัวช่วยสร้าง + พรีวิว */}
        <section className="space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <h2 className="font-semibold text-sm mb-2">🧾 รายการ (ทดลองสร้าง)</h2>
            <div className="space-y-2">
              {rows.map((r, i) => (
                <div key={i} className="flex gap-1.5 items-center">
                  <input placeholder="ชื่อรายการ" value={r.name} onChange={(e) => setRow(i, 'name', e.target.value)} className="flex-1 border rounded p-1.5 text-xs" />
                  <input placeholder="จำนวน" value={r.qty} onChange={(e) => setRow(i, 'qty', e.target.value)} className="w-14 border rounded p-1.5 text-xs" />
                  <input placeholder="หน่วย" value={r.unit} onChange={(e) => setRow(i, 'unit', e.target.value)} className="w-16 border rounded p-1.5 text-xs" />
                  <input placeholder="ราคา/หน่วย" value={r.price} onChange={(e) => setRow(i, 'price', e.target.value)} className="w-20 border rounded p-1.5 text-xs" />
                  <button onClick={() => delRow(i)} className="text-rose-500 text-xs px-1">✕</button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-2">
              <button onClick={addRow} className="text-indigo-600 text-xs hover:underline">+ เพิ่มรายการ</button>
              <div className="text-sm font-semibold">ยอดรวม: {total.toLocaleString('th-TH')} บาท</div>
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold text-sm">👀 พรีวิวข้อความ</h2>
              <div className="flex gap-2">
                <button onClick={copy} className="bg-indigo-600 text-white rounded px-3 py-1 text-xs">📋 คัดลอกข้อความ</button>
                <button disabled title="เร็วๆ นี้" className="bg-slate-100 text-slate-400 rounded px-3 py-1 text-xs cursor-not-allowed">🖼️ PNG (เร็วๆนี้)</button>
                <button disabled title="เร็วๆ นี้" className="bg-slate-100 text-slate-400 rounded px-3 py-1 text-xs cursor-not-allowed">⬆️ อัปโหลด (เร็วๆนี้)</button>
              </div>
            </div>
            <pre className="bg-slate-50 border rounded-lg p-3 text-sm whitespace-pre-wrap font-sans leading-relaxed">{preview}</pre>
          </div>
        </section>
      </div>
    </main>
  );
}
