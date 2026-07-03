'use client';
import { useEffect, useState, useCallback } from 'react';

type Mode = 'live' | 'learn' | 'off';
interface Settings { mode: Mode; startDate: string | null; replyDelaySec: number }

const MODE_OPTS: { value: Mode; icon: string; label: string; desc: string; sel: string; text: string; dot: string }[] = [
  { value: 'live', icon: '🟢', label: 'ตอบเลย', desc: 'ตอบลูกค้าจริงทาง LINE อัตโนมัติ', sel: 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300', text: 'text-emerald-700', dot: 'border-emerald-500 bg-emerald-500' },
  { value: 'learn', icon: '🟡', label: 'ตอบภายในระบบ (เรียนรู้)', desc: 'บอทคิดคำตอบ + บันทึกในระบบให้ตรวจ/เทรน แต่ไม่ส่งให้ลูกค้า', sel: 'bg-amber-50 border-amber-400 ring-1 ring-amber-300', text: 'text-amber-700', dot: 'border-amber-500 bg-amber-500' },
  { value: 'off', icon: '🔴', label: 'หยุดตอบ', desc: 'บอทไม่ทำอะไร (ให้ทีมงานดูแลเอง)', sel: 'bg-rose-50 border-rose-400 ring-1 ring-rose-300', text: 'text-rose-700', dot: 'border-rose-500 bg-rose-500' },
];

export default function BotSettings() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const r = await fetch('/api/bot-settings', { cache: 'no-store' }).then((x) => x.json());
    if (r.ok) setS(r.settings);
  }, []);
  useEffect(() => { load(); }, [load]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  async function save(patch: Partial<Settings>) {
    const r = await fetch('/api/bot-settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }).then((x) => x.json());
    if (r.ok) { setS(r.settings); flash('✅ บันทึกแล้ว'); }
  }

  if (!s) return <main className="max-w-2xl mx-auto p-5 text-sm text-slate-400">กำลังโหลด…</main>;

  return (
    <main className="max-w-2xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-1">🤖 ตั้งค่าบอท</h1>
      <p className="text-sm text-slate-600 mb-4">ควบคุมการทำงานของบอทที่ตอบลูกค้าใน LINE</p>
      {msg && <div className="mb-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{msg}</div>}

      {/* สถานะบอท (3 โหมด) */}
      <section className="bg-white rounded-xl p-5 shadow-sm border mb-4">
        <div className="font-semibold mb-3">สถานะบอท</div>
        <div className="space-y-2">
          {MODE_OPTS.map((o) => {
            const on = s.mode === o.value;
            return (
              <button key={o.value} onClick={() => save({ mode: o.value })}
                className={`w-full text-left rounded-lg border p-3 flex items-start gap-3 transition ${on ? o.sel : 'bg-white border-slate-200 hover:bg-slate-50'}`}>
                <span className="text-lg leading-none mt-0.5">{o.icon}</span>
                <span className="flex-1">
                  <span className={`text-sm font-medium ${on ? o.text : 'text-slate-700'}`}>{o.label}</span>
                  <span className="block text-xs text-slate-500 mt-0.5">{o.desc}</span>
                </span>
                <span className={`mt-1 w-4 h-4 rounded-full border-2 ${on ? o.dot : 'border-slate-300'}`} />
              </button>
            );
          })}
        </div>
      </section>

      {/* วันที่เริ่มตอบ */}
      <section className="bg-white rounded-xl p-5 shadow-sm border">
        <div className="font-semibold mb-1">📅 เริ่มตอบข้อความตั้งแต่วันที่</div>
        <p className="text-xs text-slate-500 mb-3">บอทจะ<b>ตอบเฉพาะข้อความที่ลูกค้าส่งเข้ามาตั้งแต่วันนี้เป็นต้นไป</b> — ข้อความเก่าก่อนหน้านี้จะไม่ตอบ (กันบอทไปตอบแชตเก่า/ประวัติย้อนหลังตอนเพิ่งติดตั้ง)</p>
        <div className="flex items-center gap-2">
          <input type="date" value={s.startDate || ''} onChange={(e) => save({ startDate: e.target.value || null })} className="border rounded-lg px-3 py-2 text-sm" />
          {s.startDate && <button onClick={() => save({ startDate: null })} className="text-xs text-slate-500 hover:underline">ล้าง (ตอบทุกข้อความ)</button>}
        </div>
        <div className="text-xs text-slate-500 mt-2">
          {s.startDate ? <>ตอนนี้: ตอบเฉพาะข้อความตั้งแต่ <b>{new Date(s.startDate + 'T00:00:00').toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })}</b></> : 'ตอนนี้: ตอบทุกข้อความ (ไม่จำกัดวันที่)'}
        </div>
      </section>

      {/* เวลาตอบขั้นต่ำ */}
      <section className="bg-white rounded-xl p-5 shadow-sm border mt-4">
        <div className="font-semibold mb-1">⏱️ เวลาตอบขั้นต่ำ (ให้ดูเป็นธรรมชาติ)</div>
        <p className="text-xs text-slate-500 mb-3">หน่วงให้บอทตอบช้าลงเหมือนคนกำลังพิมพ์ — บอทจะตอบเมื่อครบเวลานี้ (ถ้า AI คิดเร็วกว่า จะรอให้ครบ · 0 = ตอบทันที)</p>
        <div className="flex items-center gap-3">
          <input type="range" min={0} max={20} step={1} value={s.replyDelaySec} onChange={(e) => setS({ ...s, replyDelaySec: Number(e.target.value) })} className="flex-1" />
          <div className="flex items-center gap-1">
            <input type="number" min={0} max={60} value={s.replyDelaySec} onChange={(e) => setS({ ...s, replyDelaySec: Number(e.target.value) })} className="w-16 border rounded-lg px-2 py-1 text-sm text-center" />
            <span className="text-sm text-slate-600">วินาที</span>
          </div>
          <button onClick={() => save({ replyDelaySec: s.replyDelaySec })} className="bg-emerald-600 text-white text-sm rounded-lg px-4 py-1.5 hover:bg-emerald-700">💾 บันทึก</button>
        </div>
        <div className="text-xs text-slate-500 mt-2">{s.replyDelaySec > 0 ? <>บอทจะตอบหลังจาก ~<b>{s.replyDelaySec} วินาที</b> (รวมเวลาคิดของ AI) — กดบันทึกเพื่อใช้งาน</> : 'บอทตอบทันทีที่คิดเสร็จ'}</div>
      </section>

      <p className="text-[11px] text-slate-400 mt-3">หมายเหตุ: สวิตช์เปิด/ปิด + วันที่ มีผลกับลูกค้า LINE จริง · เวลาตอบขั้นต่ำมีผลทั้ง LINE และหน้าทดลองคุย</p>
    </main>
  );
}
