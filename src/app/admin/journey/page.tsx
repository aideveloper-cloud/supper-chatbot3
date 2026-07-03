'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

interface Stage { key: string; label: string; th: string; img: string; desc: string; outcome?: 'win' | 'loss' }
interface Item { id: string; lineUserId: string; customerName: string; contact: string; productQuery: string; status: string; total: number | null; leadTier: string | null; updatedAt: string; province?: string; quantity?: number; unit?: string; notes?: string; quoteSentAt?: string | null; followupSentAt?: string | null; stage: string; reason: string; by?: string }

// ลูกค้าใน stage นี้ "กำลังรออะไร"
const WAITING: Record<string, string> = {
  lead: 'รอเราเริ่มถามความต้องการ',
  get_info: 'รอเราสรุปข้อมูล/จัดทำราคา',
  wait_quotation: 'รอเราส่งใบเสนอราคา',
  get_quotation: 'รอลูกค้าพิจารณา/ตัดสินใจ',
  make_decision: 'รอลูกค้าตัดสินใจ (ตาม 3 วันอัตโนมัติ)',
  get_order: 'ปิดการขายแล้ว 🎉',
  loss_order: 'จบ — เสียออเดอร์',
};
const daysSince = (iso?: string | null) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / 86_400_000) : null);

const EMOJI: Record<string, string> = { lead: '🙋', get_info: '📝', wait_quotation: '⏳', get_quotation: '📄', make_decision: '🤔', get_order: '✅', loss_order: '❌' };
const RING: Record<string, string> = { lead: 'ring-slate-400', get_info: 'ring-sky-400', wait_quotation: 'ring-amber-400', get_quotation: 'ring-indigo-400', make_decision: 'ring-violet-400', get_order: 'ring-emerald-500', loss_order: 'ring-rose-500' };

function StageImg({ s, size, count }: { s: Stage; size: number; count?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative rounded-full bg-white border-2 border-slate-200 overflow-hidden flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      {broken ? <span style={{ fontSize: size * 0.5 }}>{EMOJI[s.key]}</span> : <img src={s.img} alt={s.label} onError={() => setBroken(true)} className="w-full h-full object-cover" />}
      {count != null && count > 0 && <span className="absolute -top-1 -right-1 min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center shadow">{count}</span>}
    </div>
  );
}

export default function Journey() {
  const [stages, setStages] = useState<Stage[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [sel, setSel] = useState('lead');
  const [loading, setLoading] = useState(true);
  const [aiMode, setAiMode] = useState(false);
  const [logic, setLogic] = useState<Record<string, string>>({});
  const [logicDraft, setLogicDraft] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async (ai = false) => {
    const r = await fetch('/api/journey' + (ai ? '?ai=1' : ''), { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setStages(r.stages); setItems(r.items); setCounts(r.counts); }
    setLoading(false);
  }, []);
  const loadLogic = useCallback(async () => {
    const r = await fetch('/api/journey-logic', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
    if (r?.ok) setLogic(r.logic || {});
  }, []);
  // โหมดกฎ: อัปเดตทุก 8 วิ · โหมด AI: ดึงครั้งเดียว (ไม่ poll กัน AI ทำงานถี่)
  useEffect(() => { loadLogic(); }, [loadLogic]);
  useEffect(() => {
    if (aiMode) { load(true); return; }
    load(false); const t = setInterval(() => load(false), 8000); return () => clearInterval(t);
  }, [aiMode, load]);
  useEffect(() => { setLogicDraft(logic[sel] || ''); }, [sel, logic]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  async function saveLogic() {
    const r = await fetch('/api/journey-logic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: sel, content: logicDraft }) }).then((x) => x.json());
    if (r.ok) { setLogic((l) => ({ ...l, [sel]: logicDraft })); flash('✅ บันทึก logic แล้ว — กด "จัดด้วย AI" เพื่อใช้'); }
  }
  async function onUploadLogic(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) setLogicDraft(await f.text());
  }

  const main = stages.filter((s) => !s.outcome);
  const outcomes = stages.filter((s) => s.outcome);
  const selStage = stages.find((s) => s.key === sel);
  const list = items.filter((i) => i.stage === sel);

  return (
    <main className="p-4">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-bold">🛤️ เส้นทางลูกค้า (Customer Journey)</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => setAiMode((v) => !v)} className={`text-xs px-3 py-1.5 rounded-lg border ${aiMode ? 'bg-indigo-600 text-white border-indigo-600' : 'hover:bg-slate-50'}`} title="ให้ AI อ่าน logic แต่ละ stage แล้วจัด">{aiMode ? '🤖 โหมด AI (เปิด)' : '🤖 จัดด้วย AI'}</button>
          <button onClick={() => load(aiMode)} className="text-xs px-3 py-1.5 rounded-lg border hover:bg-slate-50">รีเฟรช</button>
        </div>
      </div>
      <p className="text-sm text-slate-600 mb-2">บอทจัดลูกค้าแต่ละคนเข้า stage อัตโนมัติ — โหมดกฎ (เร็ว, อัปเดตทุก 8 วิ) หรือ <b>โหมด AI</b> (อ่าน logic ที่อัปโหลดต่อ stage)</p>
      {msg && <div className="mb-2 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{msg}</div>}
      {aiMode && <div className="mb-2 text-xs bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg px-3 py-1.5">🤖 กำลังแสดงผลจาก AI (อ่าน logic แต่ละ stage) · หยุด auto-refresh ชั่วคราว</div>}

      {loading ? <div className="text-sm text-slate-400">กำลังโหลด…</div> : (
        <div className="flex gap-4 items-start">
          {/* ── ซ้าย: stage แนวตั้ง ── */}
          <div className="w-96 shrink-0 bg-white rounded-xl border shadow-sm p-3">
            <div className="flex flex-col">
              {main.map((s, i) => (
                <div key={s.key}>
                  <button onClick={() => setSel(s.key)} className={`w-full flex items-center gap-4 p-2.5 rounded-2xl border-2 transition text-left ${sel === s.key ? `${RING[s.key]} ring-2 border-transparent bg-slate-50` : 'border-transparent hover:bg-slate-50'}`}>
                    <StageImg s={s} size={104} count={counts[s.key] || 0} />
                    <div className="min-w-0">
                      <div className={`text-lg font-bold leading-tight ${sel === s.key ? 'text-slate-800' : 'text-slate-600'}`}>{s.th}</div>
                      <div className="text-xs text-slate-400 leading-tight">{s.label}</div>
                    </div>
                  </button>
                  {i < main.length - 1 && <div className="ml-[55px] my-1 h-4 w-0.5 bg-slate-200" />}
                </div>
              ))}
              {/* fork → ได้/เสีย */}
              <div className="ml-[55px] my-1.5 h-4 w-0.5 bg-slate-200" />
              <div className="text-xs font-semibold text-slate-400 px-2 mb-1">ปลายทาง</div>
              <div className="grid grid-cols-2 gap-3">
                {outcomes.map((s) => (
                  <button key={s.key} onClick={() => setSel(s.key)} className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border-2 transition ${sel === s.key ? `${RING[s.key]} ring-2 border-transparent` : 'border-transparent'} ${s.outcome === 'win' ? 'bg-emerald-50 hover:bg-emerald-100' : 'bg-rose-50 hover:bg-rose-100'}`}>
                    <StageImg s={s} size={96} count={counts[s.key] || 0} />
                    <div className={`text-sm font-bold ${s.outcome === 'win' ? 'text-emerald-700' : 'text-rose-700'}`}>{s.th}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ── ขวา: ข้อมูลลูกค้าใน stage ที่เลือก ── */}
          {selStage && (
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-4 mb-3">
                <StageImg s={selStage} size={112} />
                <div>
                  <div className="text-2xl font-bold leading-tight">{selStage.th} <span className="text-sm text-slate-400 font-normal">{selStage.label} · {list.length} คน</span></div>
                  <div className="text-[11px] text-slate-500">{selStage.desc}</div>
                </div>
              </div>

              {/* Logic ของ stage นี้ (ให้ AI อ่านตอนจัด) */}
              <div className="bg-white rounded-xl border p-3 mb-3">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-sm font-semibold">📋 Logic ของ stage นี้ <span className="text-[11px] text-slate-400 font-normal">(AI อ่านตอน “จัดด้วย AI”)</span></div>
                  <div className="flex gap-2">
                    <label className="text-xs text-indigo-600 hover:underline cursor-pointer">📎 อัปโหลด .md<input type="file" accept=".md,.txt" className="hidden" onChange={onUploadLogic} /></label>
                    <button onClick={saveLogic} className="text-xs bg-emerald-600 text-white rounded-lg px-3 py-1 hover:bg-emerald-700">💾 บันทึก</button>
                  </div>
                </div>
                <textarea value={logicDraft} onChange={(e) => setLogicDraft(e.target.value)} placeholder={`เขียน/อัปโหลดเงื่อนไขว่าลูกค้าแบบไหน = "${selStage.th}"\nเช่น: ลูกค้าถามถึงโปรโมชัน, ขอเทียบกับเจ้าอื่น, ขอส่วนลด → ${selStage.label}`} className="w-full border rounded-lg p-2 text-xs font-mono h-28" spellCheck={false} />
              </div>

              {/* สรุปภาพรวมของ stage นี้ */}
              <div className="flex flex-wrap items-center gap-2 mb-2 text-xs">
                <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 font-medium">👥 {list.length} คน</span>
                <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700">⏳ กำลังรอ: {WAITING[selStage.key] || '-'}</span>
                {list.some((i) => i.total != null) && <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700">💰 รวม {list.reduce((s, i) => s + (i.total || 0), 0).toLocaleString()}฿</span>}
              </div>

              {list.length === 0 ? <div className="text-sm text-slate-400 bg-white rounded-xl p-6 border text-center">ยังไม่มีลูกค้าใน stage นี้</div> : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                  {list.map((it) => {
                    const d = daysSince(it.quoteSentAt);
                    return (
                    <Link key={it.id} href={`/admin/inbox?case=${it.id}`} className="block bg-white rounded-lg border p-3 hover:shadow-sm transition">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold truncate">{it.customerName || it.lineUserId}</span>
                        {it.leadTier && <span className={`text-[9px] px-1.5 rounded-full shrink-0 ${it.leadTier === 'hot' ? 'bg-rose-100 text-rose-600' : it.leadTier === 'warm' ? 'bg-amber-100 text-amber-600' : 'bg-slate-100 text-slate-500'}`}>{it.leadTier}</span>}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1"><span className="text-slate-400">อยากได้:</span> {it.productQuery || '—'}{it.quantity ? ` ${it.quantity}${it.unit || ''}` : ''}{it.province ? ` · ${it.province}` : ''}</div>
                      <div className="text-[11px] text-amber-600"><span className="text-slate-400">กำลังรอ:</span> {WAITING[it.stage] || '-'}{it.total != null ? ` · ${it.total.toLocaleString()}฿` : ''}</div>
                      {it.quoteSentAt && (
                        <div className="text-[10px] mt-1">
                          {it.followupSentAt
                            ? <span className="text-emerald-600">✅ ติดตามแล้ว (ทักครั้งเดียว)</span>
                            : d != null && d >= 3
                              ? <span className="text-rose-600">🔔 ครบ 3 วัน — จะติดตามอัตโนมัติ</span>
                              : <span className="text-slate-400">📄 เสนอราคาแล้ว {d ?? 0} วัน · ติดตามเมื่อครบ 3 วัน</span>}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-400 mt-0.5 italic">{it.by === 'ai' ? '🤖' : '💡'} {it.reason}</div>
                    </Link>
                  );})}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
