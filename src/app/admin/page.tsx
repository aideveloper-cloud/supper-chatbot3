'use client';
import { useEffect, useState, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const PROCESSING_ST = ['intake', 'scoring', 'product_gate', 'pricing', 'price_qc', 'drafting', 'sending'];
const HUMAN_ST = ['await_price_review', 'await_qc_fix', 'await_approval'];
const FILTER_LABEL: Record<string, string> = { processing: 'กำลังประมวลผล', human: 'รอคนดำเนินการ', sent: 'ส่งสำเร็จ' };

const STATUS: Record<string, { label: string; cls: string }> = {
  intake: { label: 'กำลังคุย', cls: 'bg-slate-200 text-slate-700' },
  scoring: { label: 'ให้คะแนน', cls: 'bg-blue-100 text-blue-700' },
  product_gate: { label: 'เช็คสินค้า', cls: 'bg-blue-100 text-blue-700' },
  await_price_review: { label: '⚠️ รอประเมินราคา', cls: 'bg-amber-200 text-amber-900' },
  pricing: { label: 'Price Checker', cls: 'bg-blue-100 text-blue-700' },
  price_qc: { label: 'Price QC', cls: 'bg-blue-100 text-blue-700' },
  drafting: { label: 'สร้างใบเสนอราคา', cls: 'bg-blue-100 text-blue-700' },
  qc: { label: 'ตรวจ QC', cls: 'bg-blue-100 text-blue-700' },
  await_qc_fix: { label: '⚠️ ราคาไม่ผ่าน QC', cls: 'bg-red-200 text-red-900' },
  await_approval: { label: '⏳ รออนุมัติ', cls: 'bg-purple-200 text-purple-900' },
  sending: { label: 'กำลังส่ง', cls: 'bg-blue-100 text-blue-700' },
  sent: { label: '✅ ส่งแล้ว', cls: 'bg-green-200 text-green-900' },
  rejected: { label: 'ปิดเคส', cls: 'bg-slate-300 text-slate-700' },
};
const TIER: Record<string, string> = { hot: '🔥 Hot', warm: '🌤 Warm', cold: '❄️ Cold' };

type CaseRow = {
  id: string; lineUserId: string; status: string; productQuery: string;
  productCode: string | null; quantity: number; unit: string; customerName: string;
  leadScore: number | null; leadTier: string | null; total: number | null; updatedAt: string;
};

export default function Admin() {
  return <Suspense fallback={null}><AdminInner /></Suspense>;
}

function AdminInner() {
  const sp = useSearchParams();
  const filter = sp.get('filter');
  const status = sp.get('status');
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [mode, setMode] = useState<{ ai: string; line: string; threshold: number }>();
  const [userId, setUserId] = useState('U-demo-1');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [bot, setBot] = useState<{ text: string; choices: string[]; images: string[] } | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/cases', { cache: 'no-store' }).then((x) => x.json());
    setCases(r.cases || []); setMode(r.mode);
  }, []);

  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);

  async function send(msg?: string) {
    const t = msg ?? text; if (!t.trim()) return;
    setBusy(true);
    const r = await fetch('/api/sim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, text: t }) }).then((x) => x.json());
    const msgs: { role: string; text: string; choices: string | null; images: string | null }[] = r.messages || [];
    const lastAi = [...msgs].reverse().find((m) => m.role === 'ai1');
    setBot(lastAi ? { text: lastAi.text, choices: lastAi.choices ? JSON.parse(lastAi.choices) : [], images: lastAi.images ? JSON.parse(lastAi.images) : [] } : null);
    setText(''); setBusy(false); load();
  }

  function newCustomer() {
    setUserId('U-' + Math.random().toString(36).slice(2, 6));
    setBot(null);
  }

  // ข้อความเริ่มต้น (ทริกเกอร์ HOOK) + ตัวอย่างตอบ QUALIFY
  const starters = ['สนใจรั้วครับ', 'สอบถามสินค้าหน่อยครับ'];
  const qualifyHelp = [
    '120 เมตร ชื่อสมชาย 0812345678',
    '500 เมตร ชื่อบริษัทเอบีซี 0890001111',
    'ขนาด 1 งาน ชื่อคุณเอ 0822223333',
  ];

  // กรองตาม query param จากแดชบอร์ด
  const shown = status ? cases.filter((c) => c.status === status)
    : filter === 'processing' ? cases.filter((c) => PROCESSING_ST.includes(c.status))
    : filter === 'human' ? cases.filter((c) => HUMAN_ST.includes(c.status))
    : filter === 'sent' ? cases.filter((c) => c.status === 'sent')
    : cases;

  return (
    <main className="max-w-5xl mx-auto p-5">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">📋 รายการเคส</h1>
        <div className="flex gap-2 text-xs">
          <span className={`px-2 py-1 rounded ${mode?.ai === 'live' ? 'bg-green-200 text-green-900' : 'bg-amber-200 text-amber-900'}`}>AI: {mode?.ai || '...'}</span>
          <span className={`px-2 py-1 rounded ${mode?.line === 'live' ? 'bg-green-200 text-green-900' : 'bg-amber-200 text-amber-900'}`}>LINE: {mode?.line || '...'}</span>
          <span className="px-2 py-1 rounded bg-slate-200 text-slate-700">เกณฑ์อนุมัติ: {mode?.threshold?.toLocaleString()} ฿</span>
        </div>
      </header>

      {/* simulator */}
      <section className="bg-white rounded-xl p-4 mb-5 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="text-sm font-semibold">🧪 จำลองลูกค้า LINE (ทดสอบ flow: HOOK → CHOICE → QUALIFY)</div>
          <button onClick={newCustomer} className="text-xs bg-slate-100 hover:bg-slate-200 rounded px-2 py-1">+ ลูกค้าใหม่</button>
        </div>
        <div className="flex gap-2 mb-2">
          <input value={userId} onChange={(e) => setUserId(e.target.value)} className="border rounded px-2 py-1 text-sm w-32" placeholder="LINE userId" />
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} className="border rounded px-2 py-1 text-sm flex-1" placeholder="พิมพ์ข้อความลูกค้า..." />
          <button disabled={busy} onClick={() => send()} className="bg-emerald-600 text-white rounded px-4 py-1 text-sm disabled:opacity-50">ส่ง</button>
        </div>

        {/* คำตอบบอท + ปุ่ม quick reply (จำลองหน้าจอ LINE) */}
        {bot && (
          <div className="bg-emerald-50 border border-emerald-100 rounded-lg p-2 mb-2">
            {bot.images.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-2">
                {bot.images.map((u) => (
                  <img key={u} src={u} alt="" className="h-20 rounded border" />
                ))}
              </div>
            )}
            <div className="text-xs text-slate-700 whitespace-pre-wrap">🤖 {bot.text}</div>
            {bot.choices.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {bot.choices.map((c) => (
                  <button key={c} onClick={() => send(c)} className="bg-white border border-emerald-300 text-emerald-700 rounded-full px-3 py-1 text-xs hover:bg-emerald-100">{c}</button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="text-[11px] text-slate-500 mb-1">เริ่มบทสนทนา:</div>
        <div className="flex flex-wrap gap-1 text-xs mb-2">
          {starters.map((s) => <button key={s} onClick={() => send(s)} className="bg-slate-100 hover:bg-slate-200 rounded px-2 py-1">{s}</button>)}
        </div>
        <div className="text-[11px] text-slate-500 mb-1">ตัวอย่างตอบตอน QUALIFY (จำนวน + ติดต่อ):</div>
        <div className="flex flex-wrap gap-1 text-xs">
          {qualifyHelp.map((s) => <button key={s} onClick={() => send(s)} className="bg-slate-100 hover:bg-slate-200 rounded px-2 py-1">{s}</button>)}
        </div>
        <p className="text-[11px] text-slate-400 mt-2">ลำดับ: พิมพ์เริ่มบทสนทนา → กดปุ่มหมวดที่เด้งขึ้น → ตอบจำนวน+ชื่อ+เบอร์ → ระบบเดิน flow จนได้ใบเสนอราคา</p>
      </section>

      {/* filter chip */}
      {(filter || status) && (
        <div className="flex items-center gap-2 mb-2 text-sm">
          <span className="bg-indigo-100 text-indigo-800 rounded-full px-3 py-1">กรอง: {status ? (STATUS[status]?.label || status) : FILTER_LABEL[filter!] || filter}</span>
          <Link href="/admin" className="text-slate-500 hover:underline text-xs">ล้างตัวกรอง ✕</Link>
        </div>
      )}

      {/* cases */}
      <section className="grid gap-2">
        {shown.length === 0 && <div className="text-slate-400 text-sm text-center py-8">ไม่มีเคสในตัวกรองนี้</div>}
        {shown.map((c) => {
          const s = STATUS[c.status] || { label: c.status, cls: 'bg-slate-200' };
          return (
            <Link key={c.id} href={`/admin/${c.id}`} className="bg-white rounded-lg p-3 shadow-sm hover:shadow flex items-center justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs ${s.cls}`}>{s.label}</span>
                  {c.leadTier && <span className="text-xs">{TIER[c.leadTier]} {c.leadScore}</span>}
                </div>
                <div className="text-sm mt-1 truncate">{c.customerName || c.lineUserId} · {c.productQuery || '(ยังไม่ระบุสินค้า)'}</div>
                <div className="text-xs text-slate-500">{c.productCode || '—'} · {c.quantity ? `${c.quantity} ${c.unit}` : ''}</div>
              </div>
              <div className="text-right shrink-0 ml-3">
                {c.total != null && <div className="font-semibold text-sm">{c.total.toLocaleString()} ฿</div>}
                <div className="text-[11px] text-slate-400">{new Date(c.updatedAt).toLocaleTimeString('th-TH')}</div>
              </div>
            </Link>
          );
        })}
      </section>
    </main>
  );
}
