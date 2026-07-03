'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

type Case = { id: string; status: string; intakeStage?: string; customerName?: string; lineUserId?: string; total?: number | null };

const STEPS = [
  { key: 'hook', label: 'HOOK · ทักทาย', img: '/workers/1.png', role: 'พนักงานต้อนรับ' },
  { key: 'choice', label: 'CHOICE · เลือกหมวด', img: '/workers/2.png', role: 'แนะนำสินค้า' },
  { key: 'qualify', label: 'QUALIFY · เก็บข้อมูล', img: '/workers/3.png', role: 'เก็บความต้องการ' },
  { key: 'scoring', label: 'ให้คะแนน Lead', img: '/workers/4.png', role: 'วิเคราะห์ลูกค้า' },
  { key: 'product_gate', label: 'ตรวจสินค้า', img: '/workers/5.png', role: 'ตรวจรายการอนุมัติ' },
  { key: 'pricing', label: 'Price Checker', img: '/workers/6.png', role: 'คิดราคา' },
  { key: 'price_qc', label: 'Price QC Agent', img: '/workers/7.png', role: 'ตรวจสอบราคา' },
  { key: 'drafting', label: 'ออกใบเสนอราคา', img: '/workers/8.png', role: 'จัดทำเอกสาร' },
  { key: 'sending', label: 'ส่ง LINE', img: '/workers/9.png', role: 'ส่งให้ลูกค้า' },
  { key: 'sent', label: 'ส่งสำเร็จ', img: '/workers/10.png', role: 'เสร็จสิ้น' },
];
const HUMAN = [
  { key: 'await_price_review', label: 'รอประเมินราคา', img: '/workers/review.png' },
  { key: 'await_qc_fix', label: 'ราคาไม่ผ่าน QC', img: '/workers/qcfix.png' },
  { key: 'await_approval', label: 'รออนุมัติ', img: '/workers/approval.png' },
];

const stepOf = (c: Case) => (c.status === 'intake' ? c.intakeStage || 'hook' : c.status);

export default function Dashboard() {
  const [cases, setCases] = useState<Case[]>([]);
  const load = useCallback(async () => {
    const r = await fetch('/api/cases', { cache: 'no-store' }).then((x) => x.json());
    setCases(r.cases || []);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);

  const count: Record<string, number> = {};
  for (const c of cases) count[stepOf(c)] = (count[stepOf(c)] || 0) + 1;
  const inStep = (k: string) => cases.filter((c) => stepOf(c) === k);
  const humanCount = HUMAN.reduce((s, h) => s + (count[h.key] || 0), 0);
  const sentCount = count['sent'] || 0;
  const processing = cases.filter((c) => !['sent', 'rejected', ...HUMAN.map((h) => h.key)].includes(c.status));

  const sentPct = cases.length ? Math.round((sentCount / cases.length) * 100) : 0;
  return (
    <main className="max-w-5xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-4">📊 แดชบอร์ดสายการทำงาน</h1>

      <div className="grid grid-cols-4 gap-2 mb-6">
        <Kpi label="ทั้งหมด" value={cases.length} cls="from-slate-500 to-slate-700" href="/admin" />
        <Kpi label="กำลังประมวลผล" value={processing.length} cls="from-blue-500 to-indigo-600" pulse={processing.length > 0} href="/admin?filter=processing" />
        <Kpi label="รอคนดำเนินการ" value={humanCount} cls="from-amber-500 to-orange-600" pulse={humanCount > 0} href="/admin?filter=human" />
        <Kpi label="ส่งสำเร็จ" value={sentCount} cls="from-emerald-500 to-green-600" href="/admin?filter=sent" />
      </div>

      <div className="grid lg:grid-cols-5 gap-4 items-start">
        {/* ซ้าย: สายการทำงาน */}
        <div className="lg:col-span-3 bg-white rounded-xl p-4 shadow-sm">
          <div className="text-sm font-bold mb-3">🔄 สายการทำงาน</div>
          {STEPS.map((s, i) => {
            const n = count[s.key] || 0;
            const busy = n > 0;
            const done = s.key === 'sent';
            return (
              <div key={s.key} className="flex items-stretch gap-3">
                <div className="flex flex-col items-center w-32 shrink-0">
                  <div className={`booth ${busy ? (done ? 'done' : 'busy') : 'idle'}`}>
                    <img src={s.img} alt="" className="person-img" />
                    {busy && !done && <span className="tool">⚙️</span>}
                    {n > 0 && <span className="count">{n}</span>}
                  </div>
                  {i < STEPS.length - 1 && <div className={`conn ${busy ? 'conn-on' : ''}`} />}
                </div>
                <div className={`flex-1 pb-4 ${busy ? '' : 'opacity-50'}`}>
                  <div className="flex items-center gap-2 pt-3">
                    <span className="text-lg font-bold">{s.label}</span>
                    {busy && !done && <span className="text-xs text-blue-600 dots">กำลังทำงาน</span>}
                  </div>
                  <div className="text-sm text-slate-500">{s.role}{busy ? ` · ${n} เคส` : ''}</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {inStep(s.key).slice(0, 8).map((c) => (
                      <Link key={c.id} href={`/admin/${c.id}`} className="text-[11px] bg-slate-50 border rounded-full px-2 py-0.5 hover:bg-slate-100">
                        {c.customerName || c.lineUserId}{c.total != null ? ` · ${c.total.toLocaleString()}฿` : ''}
                      </Link>
                    ))}
                    {n > 8 && <span className="text-[11px] text-slate-400 px-1">+{n - 8}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ขวา: รอคนตัดสินใจ + สรุป */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-sm font-bold mb-3">🙋 รอคนตัดสินใจ</div>
            <div className="space-y-2">
              {HUMAN.map((h) => {
                const n = count[h.key] || 0;
                return (
                  <Link key={h.key} href={`/admin?status=${h.key}`} className={`flex items-center gap-3 rounded-lg p-2 border transition hover:shadow-sm ${n > 0 ? 'bg-amber-50 border-amber-300 wait' : 'bg-slate-50 border-slate-200'}`}>
                    <img src={h.img} alt="" className={`w-14 h-14 rounded-full object-cover shrink-0 ${n > 0 ? 'person-wait' : 'grayscale opacity-40'}`} />
                    <div className="flex-1 text-sm text-slate-700">{h.label}</div>
                    <div className={`text-2xl font-bold ${n > 0 ? 'text-amber-700' : 'text-slate-300'}`}>{n}</div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm">
            <div className="text-sm font-bold mb-3">📈 สรุปภาพรวม</div>
            <Stat label="เคสทั้งหมด" v={cases.length} cls="text-slate-700" />
            <Stat label="กำลังประมวลผล" v={processing.length} cls="text-blue-600" />
            <Stat label="รอคนดำเนินการ" v={humanCount} cls="text-amber-600" />
            <Stat label="ส่งสำเร็จ" v={sentCount} cls="text-emerald-600" />
            <div className="mt-3 pt-3 border-t">
              <div className="flex justify-between text-xs text-slate-500 mb-1"><span>อัตราส่งสำเร็จ</span><span className="font-semibold text-emerald-600">{sentPct}%</span></div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-gradient-to-r from-emerald-400 to-green-500 transition-all" style={{ width: `${sentPct}%` }} /></div>
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .booth { position:relative; width:120px; height:120px; border-radius:50%; display:flex; align-items:center; justify-content:center; transition:all .4s; }
        .person-img { width:100%; height:100%; border-radius:50%; object-fit:cover; display:block; background:#fff; }
        .booth.idle { filter:grayscale(.8); opacity:.5; }
        .booth.busy { box-shadow:0 0 0 0 rgba(59,130,246,.5),0 0 0 3px #fff; animation:ring 1.9s ease-out infinite; }
        .booth.busy .person-img { animation:bob .8s ease-in-out infinite; }
        .booth.done { box-shadow:0 0 0 3px #86efac, 0 4px 14px rgba(16,185,129,.35); }
        .tool { position:absolute; bottom:2px; right:2px; font-size:26px; animation:spin 2.2s linear infinite; }
        .count { position:absolute; top:-4px; right:-4px; min-width:28px; height:28px; padding:0 6px; border-radius:14px; background:#ef4444; color:#fff; font-size:15px; font-weight:700; display:flex; align-items:center; justify-content:center; box-shadow:0 1px 4px rgba(0,0,0,.25); }
        .conn { width:3px; flex:1; min-height:20px; background:#e2e8f0; border-radius:2px; }
        .conn-on { background:linear-gradient(180deg,#6366f1,#a5b4fc,#6366f1); background-size:100% 200%; animation:flow 1.1s linear infinite; }
        .person-wait { animation:wait 2s ease-in-out infinite; }
        .wait { animation:glow 2s ease-in-out infinite; }
        .dots::after { content:'...'; animation:dots 1.4s steps(4,end) infinite; }
        @keyframes bob { 0%,100%{transform:translateY(0) scale(1)} 50%{transform:translateY(-3px) scale(1.04)} }
        @keyframes wait { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-3px)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes flow { 0%{background-position:0 0} 100%{background-position:0 -26px} }
        @keyframes ring { 0%{box-shadow:0 0 0 0 rgba(59,130,246,.45)} 70%{box-shadow:0 0 0 9px rgba(59,130,246,0)} 100%{box-shadow:0 0 0 0 rgba(59,130,246,0)} }
        @keyframes glow { 0%,100%{box-shadow:0 0 0 0 rgba(245,158,11,0)} 50%{box-shadow:0 0 0 4px rgba(245,158,11,.25)} }
        @keyframes dots { 0%{content:''} 25%{content:'.'} 50%{content:'..'} 75%{content:'...'} }
      ` }} />
    </main>
  );
}

function Stat({ label, v, cls }: { label: string; v: number; cls: string }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-slate-600">{label}</span>
      <span className={`font-bold ${cls}`}>{v}</span>
    </div>
  );
}

function Kpi({ label, value, cls, pulse, href }: { label: string; value: number; cls: string; pulse?: boolean; href: string }) {
  return (
    <Link href={href} className={`rounded-xl p-3 text-white bg-gradient-to-br ${cls} ${pulse ? 'animate-pulse' : ''} block hover:brightness-110 transition`}>
      <div className="text-2xl font-bold leading-none">{value}</div>
      <div className="text-[11px] opacity-90 mt-1">{label} ›</div>
    </Link>
  );
}
