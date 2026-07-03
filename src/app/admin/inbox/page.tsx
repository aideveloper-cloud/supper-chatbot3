'use client';
import { useEffect, useState, useRef, useCallback } from 'react';

interface CaseRow { id: string; lineUserId: string; status: string; customerName: string; contact: string; productQuery: string; lineMessage: string | null; total: number | null; updatedAt: string }
interface Msg { id: string; role: string; text: string; choices: string | null; images: string | null; createdAt: string }

const STATUS_COLOR: Record<string, string> = {
  intake: 'bg-slate-200 text-slate-600', await_contact: 'bg-violet-100 text-violet-700',
  await_price_review: 'bg-orange-100 text-orange-700', await_qc_fix: 'bg-orange-100 text-orange-700', await_approval: 'bg-orange-100 text-orange-700',
  sent: 'bg-emerald-100 text-emerald-700', rejected: 'bg-rose-100 text-rose-700',
};
const J = (s: string | null): string[] => { try { return s ? JSON.parse(s) : []; } catch { return []; } };
const fmtTime = (s: string) => { try { return new Date(s).toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
const fmtClock = (s: string) => { try { return new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

export default function Inbox() {
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [sel, setSel] = useState<string>('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [q, setQ] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const selRef = useRef(sel); selRef.current = sel;

  const loadCases = useCallback(async () => {
    const r = await fetch('/api/cases', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r?.ok) setCases(r.cases || []);
  }, []);
  const loadMsgs = useCallback(async (id: string) => {
    if (!id) return;
    const r = await fetch('/api/cases/' + id, { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r?.ok && selRef.current === id) setMsgs(r.messages || []);
  }, []);

  // เปิดบทสนทนาที่ส่งมาจาก ?case= (เช่น คลิกจากหน้าเส้นทางลูกค้า)
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('case'); if (id) { setSel(id); setMsgs([]); } }, []);
  useEffect(() => { loadCases(); const t = setInterval(loadCases, 6000); return () => clearInterval(t); }, [loadCases]);
  useEffect(() => { if (!sel) return; loadMsgs(sel); const t = setInterval(() => loadMsgs(sel), 4000); return () => clearInterval(t); }, [sel, loadMsgs]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs]);

  const selCase = cases.find((c) => c.id === sel);
  const lastBotText = (() => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'ai1' || msgs[i].role === 'ai2') return msgs[i].text; return ''; })();

  async function send() {
    if (!input.trim() || !sel || sending) return;
    setSending(true);
    const text = input; setInput('');
    setMsgs((m) => [...m, { id: 'tmp' + Date.now(), role: 'admin', text, choices: null, images: null, createdAt: new Date().toISOString() }]);
    await fetch('/api/cases/' + sel + '/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).catch(() => {});
    await loadMsgs(sel);
    setSending(false);
  }

  const shown = q ? cases.filter((c) => (c.customerName + c.lineUserId + c.contact + c.productQuery).toLowerCase().includes(q.toLowerCase())) : cases;

  return (
    <main className="p-4">
      <h1 className="text-xl font-bold mb-3">💬 รายการตอบ</h1>
      <div className="flex gap-3 h-[76vh] bg-white rounded-xl border shadow-sm overflow-hidden">
        {/* ซ้าย: รายชื่อลูกค้า */}
        <div className="w-72 shrink-0 border-r flex flex-col">
          <div className="p-2 border-b">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 ค้นหาลูกค้า…" className="w-full border rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <div className="flex-1 overflow-auto">
            {shown.length === 0 && <div className="text-center text-slate-400 text-sm py-8">ยังไม่มีบทสนทนา</div>}
            {shown.map((c) => {
              const name = c.customerName || c.lineUserId;
              const snippet = c.lineMessage?.split('\n')[0] || c.productQuery || '—';
              return (
                <button key={c.id} onClick={() => { setSel(c.id); setMsgs([]); }} className={`w-full text-left px-3 py-2 border-b flex gap-2 items-center hover:bg-slate-50 ${sel === c.id ? 'bg-indigo-50' : ''}`}>
                  <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm font-bold shrink-0">{(name || '?').slice(0, 1)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-medium truncate">{name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{fmtTime(c.updatedAt)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-500 truncate flex-1">{snippet}</span>
                      <span className={`text-[9px] px-1.5 rounded-full shrink-0 ${STATUS_COLOR[c.status] || 'bg-slate-100 text-slate-500'}`}>{c.status}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ขวา: บทสนทนา */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selCase ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">← เลือกลูกค้าทางซ้ายเพื่อดูบทสนทนา</div>
          ) : (
            <>
              <div className="px-4 py-2 border-b flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{selCase.customerName || selCase.lineUserId}</div>
                  <div className="text-[11px] text-slate-400">{selCase.contact || selCase.lineUserId}{selCase.total != null ? ` · ${selCase.total.toLocaleString()}฿` : ''}</div>
                </div>
                <span className={`text-[10px] px-2 py-0.5 rounded-full ${STATUS_COLOR[selCase.status] || 'bg-slate-100'}`}>{selCase.status}</span>
              </div>
              <div className="flex-1 overflow-auto p-4 space-y-2 bg-slate-50">
                {msgs.map((m) => {
                  const cust = m.role === 'customer';
                  const sys = m.role === 'system';
                  const admin = m.role === 'admin';
                  const imgs = J(m.images), choices = J(m.choices);
                  if (sys) return <div key={m.id} className="text-center text-[11px] text-slate-400">{m.text}</div>;
                  return (
                    <div key={m.id} className={`flex flex-col ${cust ? 'items-start' : 'items-end'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${cust ? 'bg-white border rounded-bl-sm' : admin ? 'bg-sky-500 text-white rounded-br-sm' : 'bg-emerald-500 text-white rounded-br-sm'}`}>{m.text}</div>
                      {!!imgs.length && <div className="flex flex-wrap gap-1 mt-1 justify-end">{imgs.map((u, i) => <img key={i} src={u} alt="" className="h-24 w-24 object-cover rounded-lg border" />)}</div>}
                      {!cust && !!choices.length && <div className="flex flex-wrap gap-1 mt-1 justify-end">{choices.map((c, i) => <span key={i} className="text-[10px] border rounded-full px-2 py-0.5 text-slate-500">{c}</span>)}</div>}
                      <div className="text-[10px] text-slate-400 mt-0.5">{admin ? '🧑‍💼 แอดมิน · ' : !cust ? '🤖 บอท · ' : ''}{fmtClock(m.createdAt)}</div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
              {/* กล่องตอบเอง */}
              <div className="border-t p-2">
                {lastBotText && <button onClick={() => setInput(lastBotText)} className="text-[11px] text-indigo-600 hover:underline mb-1">↩︎ ใช้คำตอบของบอท</button>}
                <div className="flex gap-2">
                  <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} placeholder="พิมพ์ตอบลูกค้าเอง… (ส่งผ่าน LINE)" className="flex-1 border rounded-lg px-3 py-2 text-sm" />
                  <button onClick={send} disabled={sending || !input.trim()} className="bg-sky-600 text-white rounded-lg px-4 text-sm disabled:opacity-50">ส่ง</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <p className="text-[11px] text-slate-400 mt-2">อัปเดตอัตโนมัติทุกไม่กี่วินาที · ตอบเองจะส่งให้ลูกค้าทาง LINE ทันที (ฟ้า=แอดมิน · เขียว=บอท · ขาว=ลูกค้า)</p>
    </main>
  );
}
