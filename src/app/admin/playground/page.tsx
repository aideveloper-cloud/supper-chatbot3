'use client';
import { useState, useEffect, useRef, useCallback } from 'react';

interface Msg { id: string; role: string; text: string; choices: string | null; images: string | null; createdAt: string }
interface Ev { type: string; detail: string; actor: string; createdAt: string }
interface CaseInfo { id: string; status: string; intakeStage: string; pendingField: string | null; category: string | null; total: number | null; leadScore: number | null; leadTier: string | null; productCode: string | null }

const STATUS_COLOR: Record<string, string> = {
  intake: 'bg-slate-200 text-slate-700', scoring: 'bg-amber-100 text-amber-700', product_gate: 'bg-amber-100 text-amber-700',
  pricing: 'bg-blue-100 text-blue-700', price_qc: 'bg-blue-100 text-blue-700', drafting: 'bg-blue-100 text-blue-700',
  await_price_review: 'bg-orange-100 text-orange-700', await_qc_fix: 'bg-orange-100 text-orange-700', await_approval: 'bg-orange-100 text-orange-700',
  await_contact: 'bg-violet-100 text-violet-700', sent: 'bg-emerald-100 text-emerald-700', rejected: 'bg-rose-100 text-rose-700',
};
const STARTERS = ['สนใจรั้วตะแกรงเหล็กครับ', 'สนใจรั้วตาข่ายครับ', 'สนใจประตูครับ', 'รับประกันกี่ปีครับ'];
const fmtTime = (s: string) => { try { return new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch { return ''; } };
const J = (s: string | null): string[] => { try { return s ? JSON.parse(s) : []; } catch { return []; } };

export default function Playground() {
  const [userId, setUserId] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [ci, setCi] = useState<CaseInfo | null>(null);
  const [events, setEvents] = useState<Ev[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDebug, setShowDebug] = useState(true);
  const [editId, setEditId] = useState('');     // id ข้อความที่กำลังแก้คำพูด
  const [editText, setEditText] = useState('');
  const [toast, setToast] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2500); };
  async function savePhrasing() {
    if (!ci?.pendingField) return;
    const r = await fetch('/api/phrasing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: ci.category, field: ci.pendingField, text: editText }) }).then((x) => x.json());
    setEditId('');
    if (r.ok) {
      setMsgs((m) => m.map((x) => (x.id === editId ? { ...x, text: editText } : x)));
      flash('✅ บันทึกแล้ว — ครั้งหน้าบอทจะถามคำถามนี้ด้วยคำพูดนี้เป๊ะ');
    } else flash('❌ ' + (r.error || 'บันทึกไม่สำเร็จ'));
  }

  const newCustomer = useCallback(() => {
    setUserId('SIM-' + Date.now().toString(36) + Math.floor(Math.random() * 1000));
    setMsgs([]); setCi(null); setEvents([]); setInput('');
  }, []);
  useEffect(() => { newCustomer(); }, [newCustomer]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy]);

  async function loadEvents(id: string) {
    const r = await fetch('/api/cases/' + id, { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r?.ok) setEvents(r.events || []);
  }

  async function send(text: string) {
    if (!text.trim() || busy || !userId) return;
    setBusy(true); setInput('');
    setMsgs((m) => [...m, { id: 'tmp' + Date.now(), role: 'customer', text, choices: null, images: null, createdAt: new Date().toISOString() }]);
    try {
      const r = await fetch('/api/sim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, text }) }).then((x) => x.json());
      if (r.ok) { setMsgs(r.messages || []); setCi(r.case); loadEvents(r.case.id); }
      else setMsgs((m) => [...m, { id: 'e' + Date.now(), role: 'system', text: '❌ ' + (r.error || 'error'), choices: null, images: null, createdAt: new Date().toISOString() }]);
    } catch {
      setMsgs((m) => [...m, { id: 'e' + Date.now(), role: 'system', text: '❌ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้', choices: null, images: null, createdAt: new Date().toISOString() }]);
    }
    setBusy(false);
  }

  const lastBotChoices = (() => { for (let i = msgs.length - 1; i >= 0; i--) { if (msgs[i].role !== 'customer') return J(msgs[i].choices); } return []; })();
  const lastBotId = (() => { for (let i = msgs.length - 1; i >= 0; i--) { const r = msgs[i].role; if (r !== 'customer' && r !== 'system') return msgs[i].id; } return ''; })();

  return (
    <main className="max-w-5xl mx-auto p-4">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-xl font-bold">🧪 ทดลองคุย (จำลองลูกค้า LINE)</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowDebug((v) => !v)} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-slate-50">{showDebug ? 'ซ่อน' : 'แสดง'} debug</button>
          <button onClick={newCustomer} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">+ ลูกค้าใหม่</button>
        </div>
      </div>

      {toast && <div className="mb-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{toast}</div>}

      <div className={`grid gap-4 ${showDebug ? 'lg:grid-cols-5' : ''}`}>
        {/* แชต */}
        <div className={showDebug ? 'lg:col-span-3' : ''}>
          <div className="bg-white rounded-xl shadow-sm border flex flex-col h-[70vh]">
            <div className="px-4 py-2 border-b text-xs text-slate-500 flex items-center justify-between">
              <span>👤 {userId || '—'}</span>
              {ci && <span className={`px-2 py-0.5 rounded-full ${STATUS_COLOR[ci.status] || 'bg-slate-100'}`}>{ci.status}</span>}
            </div>
            {/* ข้อความ */}
            <div className="flex-1 overflow-auto p-4 space-y-2 bg-slate-50">
              {msgs.length === 0 && <div className="text-center text-slate-400 text-sm mt-10">พิมพ์ข้อความ หรือกดปุ่มเริ่มต้นด้านล่างเพื่อเริ่มคุยกับบอท</div>}
              {msgs.map((m) => {
                const me = m.role === 'customer';
                const sys = m.role === 'system';
                const imgs = J(m.images), choices = J(m.choices);
                return (
                  <div key={m.id} className={`flex flex-col ${me ? 'items-end' : 'items-start'}`}>
                    {sys ? (
                      <div className="text-[11px] text-rose-500 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">{m.text}</div>
                    ) : (
                      <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${me ? 'bg-emerald-500 text-white rounded-br-sm' : 'bg-white border rounded-bl-sm'}`}>{m.text}</div>
                    )}
                    {!!imgs.length && <div className="flex flex-wrap gap-1 mt-1">{imgs.map((u, i) => <img key={i} src={u} alt="" className="h-28 w-28 object-cover rounded-lg border" />)}</div>}
                    {!me && !!choices.length && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {choices.map((c, i) => <button key={i} onClick={() => send(c)} disabled={busy} className="text-xs px-3 py-1 rounded-full border border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50">{c}</button>)}
                      </div>
                    )}
                    {/* แก้คำพูดบอท (เฉพาะคำถามเก็บข้อมูลล่าสุด) */}
                    {!me && !sys && m.id === lastBotId && ci?.pendingField && (
                      editId === m.id ? (
                        <div className="mt-1 w-[80%]">
                          <textarea value={editText} onChange={(e) => setEditText(e.target.value)} className="w-full border rounded-lg p-2 text-sm h-16" />
                          <div className="flex gap-2 mt-1">
                            <button onClick={savePhrasing} className="text-xs bg-emerald-600 text-white px-3 py-1 rounded-lg hover:bg-emerald-700">💾 บันทึกคำพูด</button>
                            <button onClick={() => setEditId('')} className="text-xs text-slate-500 px-2">ยกเลิก</button>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => { setEditId(m.id); setEditText(m.text); }} className="text-[11px] text-indigo-500 hover:underline mt-0.5">✏️ แก้คำพูด (จำไว้ใช้ครั้งหน้า)</button>
                      )
                    )}
                    <div className="text-[10px] text-slate-400 mt-0.5">{fmtTime(m.createdAt)}</div>
                  </div>
                );
              })}
              {busy && <div className="flex items-center gap-1.5 text-slate-400 text-sm"><span className="animate-pulse">🤖 บอทกำลังพิมพ์…</span></div>}
              <div ref={endRef} />
            </div>
            {/* ปุ่มเริ่มต้น */}
            {msgs.length === 0 && (
              <div className="px-3 py-2 border-t flex flex-wrap gap-1.5">
                {STARTERS.map((s) => <button key={s} onClick={() => send(s)} className="text-xs px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200">{s}</button>)}
              </div>
            )}
            {/* quick reply ของบอทล่าสุด */}
            {!!lastBotChoices.length && msgs.length > 0 && (
              <div className="px-3 py-2 border-t flex flex-wrap gap-1.5 bg-emerald-50/40">
                {lastBotChoices.map((c, i) => <button key={i} onClick={() => send(c)} disabled={busy} className="text-xs px-3 py-1 rounded-full border border-emerald-300 text-emerald-700 bg-white hover:bg-emerald-100 disabled:opacity-50">{c}</button>)}
              </div>
            )}
            {/* กล่องพิมพ์ */}
            <div className="p-2 border-t flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(input); }} placeholder="พิมพ์ข้อความลูกค้า… (Enter ส่ง)" disabled={busy} className="flex-1 border rounded-lg px-3 py-2 text-sm" />
              <button onClick={() => send(input)} disabled={busy || !input.trim()} className="bg-emerald-600 text-white rounded-lg px-4 text-sm disabled:opacity-50">ส่ง</button>
            </div>
          </div>
        </div>

        {/* debug */}
        {showDebug && (
          <div className="lg:col-span-2 space-y-3">
            <div className="bg-white rounded-xl shadow-sm border p-3">
              <div className="text-sm font-semibold mb-2">🔎 สถานะเคส</div>
              {ci ? (
                <table className="w-full text-xs">
                  <tbody>
                    {[['สถานะ', ci.status], ['ขั้น intake', ci.intakeStage || '-'], ['รอตอบ (pendingField)', ci.pendingField || '-'], ['หมวด', ci.category || '-'], ['รหัสสินค้า', ci.productCode || '-'], ['ยอดรวม', ci.total != null ? ci.total.toLocaleString() + ' บาท' : '-'], ['Lead', ci.leadScore != null ? `${ci.leadScore} (${ci.leadTier || '-'})` : '-']].map(([k, v]) => (
                      <tr key={k as string} className="border-b last:border-0"><td className="py-1 text-slate-500 pr-2">{k}</td><td className="py-1 font-medium text-right">{v as string}</td></tr>
                    ))}
                  </tbody>
                </table>
              ) : <div className="text-xs text-slate-400">ยังไม่มีเคส — ส่งข้อความก่อน</div>}
            </div>
            <div className="bg-white rounded-xl shadow-sm border p-3">
              <div className="text-sm font-semibold mb-2">📜 Event log (flow ภายใน)</div>
              <div className="space-y-1 max-h-[40vh] overflow-auto">
                {events.length === 0 ? <div className="text-xs text-slate-400">—</div> : events.map((e, i) => (
                  <div key={i} className="text-[11px] border-b last:border-0 pb-1">
                    <span className="text-slate-400">{fmtTime(e.createdAt)}</span>{' '}
                    <span className="inline-block px-1.5 rounded bg-slate-100 text-slate-600">{e.type}</span>{' '}
                    <span className="text-slate-400">[{e.actor}]</span>
                    <div className="text-slate-700">{e.detail}</div>
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-400">💡 ส่งข้อความแล้วดู event log เพื่อไล่ว่าบอทตัดสินใจอะไรในแต่ละขั้น — เจอบั๊กตรงไหนบอกได้เลย</p>
          </div>
        )}
      </div>
    </main>
  );
}
