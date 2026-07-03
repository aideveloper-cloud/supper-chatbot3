'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

type Case = Record<string, any>;
type Msg = { id: string; role: string; text: string; choices: string | null; images: string | null; createdAt: string };
type Evt = { id: string; type: string; detail: string; actor: string; createdAt: string };

export default function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<Case>();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [evts, setEvts] = useState<Evt[]>([]);
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/cases/${id}`, { cache: 'no-store' }).then((x) => x.json());
    if (r.ok) { setC(r.case); setMsgs(r.messages); setEvts(r.events); }
  }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    await fetch(`/api/cases/${id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    setBusy(false); load();
  }

  if (!c) return <main className="max-w-3xl mx-auto p-5">กำลังโหลด...</main>;
  const issues: string[] = c.qcIssues ? JSON.parse(c.qcIssues) : [];

  return (
    <main className="max-w-3xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับ</Link>
      <h1 className="text-lg font-bold mt-2">{c.customerName || c.lineUserId}</h1>
      <div className="text-sm text-slate-600">สถานะ: <b>{c.status}</b>{c.status === 'intake' && c.intakeStage ? ` · ขั้น ${c.intakeStage.toUpperCase()}` : ''} · หมวด: {c.category || '—'} · lead: {c.leadScore ?? '—'} ({c.leadTier ?? '—'})</div>

      {/* การ์ดสรุป */}
      <div className="grid grid-cols-2 gap-2 my-3 text-sm">
        <Info label="สินค้า" v={`${c.productQuery || '—'}`} />
        <Info label="รหัส/จำนวน" v={`${c.productCode || '—'} · ${c.quantity || 0} ${c.unit || ''}`} />
        <Info label="ติดต่อ" v={`${c.contact || '—'} · ${c.province || ''}`} />
        <Info label="ยอดสุทธิ" v={c.total != null ? `${c.total.toLocaleString()} ฿ ${c.needsApproval ? '(เกินเกณฑ์)' : ''}` : '—'} />
      </div>

      {c.notes && (
        <div className="bg-white rounded-xl p-3 shadow-sm text-sm mb-1">
          <div className="text-[11px] text-slate-400 mb-1">ข้อมูลที่เก็บจาก QUALIFY</div>
          {c.notes}
        </div>
      )}

      {/* ปุ่มตัดสินใจของคน ตามสถานะ */}
      {c.status === 'await_price_review' && (
        <Panel title="⚠️ รอประเมินราคา — สินค้าไม่อยู่ในรายการ/ก้ำกึ่ง">
          <button disabled={busy} onClick={() => act({ type: 'approve_pricing' })} className="btn bg-emerald-600">อนุมัติให้คิดราคาอัตโนมัติ</button>
          <div className="flex gap-2 items-center mt-2">
            <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="ใส่ยอดสุทธิเอง (บาท)" className="border rounded px-2 py-1 text-sm w-48" />
            <button disabled={busy || !manual} onClick={() => act({ type: 'manual_quote', total: Number(manual) })} className="btn bg-blue-600">ใช้ราคานี้ → Price QC</button>
          </div>
          <button disabled={busy} onClick={() => act({ type: 'reject' })} className="btn bg-slate-500 mt-2">ปฏิเสธ/ปิดเคส</button>
        </Panel>
      )}
      {c.status === 'await_qc_fix' && (
        <Panel title="⚠️ Price QC Agent ตรวจราคาไม่ผ่าน">
          {issues.length > 0 && <ul className="text-sm text-red-700 list-disc ml-5 mb-2">{issues.map((i, k) => <li key={k}>{i}</li>)}</ul>}
          <button disabled={busy} onClick={() => act({ type: 'override_send' })} className="btn bg-amber-600">ยอมรับราคา → สร้างใบเสนอราคา</button>
          <button disabled={busy} onClick={() => act({ type: 'send_back_fix' })} className="btn bg-blue-600 mt-2">คิดราคาใหม่</button>
          <button disabled={busy} onClick={() => act({ type: 'reject' })} className="btn bg-slate-500 mt-2">ปฏิเสธ/ปิดเคส</button>
        </Panel>
      )}
      {c.status === 'await_approval' && (
        <Panel title="⏳ รออนุมัติ (ยอดเกินเกณฑ์)">
          <button disabled={busy} onClick={() => act({ type: 'approve_send' })} className="btn bg-emerald-600">อนุมัติ → ส่ง LINE</button>
          <button disabled={busy} onClick={() => act({ type: 'reject' })} className="btn bg-slate-500 mt-2">ปฏิเสธ/ปิดเคส</button>
        </Panel>
      )}

      {/* ใบเสนอราคา */}
      {c.quoteMd && (
        <Panel title={`📄 ใบเสนอราคา ${c.quoteNo || ''}`}>
          <pre className="text-xs whitespace-pre-wrap bg-slate-50 rounded p-3 overflow-auto">{c.quoteMd}</pre>
        </Panel>
      )}

      {/* แชท */}
      <Panel title="💬 บทสนทนา">
        <div className="space-y-1">
          {msgs.map((m) => (
            <div key={m.id} className={`text-sm ${m.role === 'customer' ? 'text-right' : ''}`}>
              {m.images && (
                <div className="flex flex-wrap gap-1 mb-1">
                  {(JSON.parse(m.images) as string[]).map((u) => <img key={u} src={u} alt="" className="h-16 rounded border" />)}
                </div>
              )}
              <span className={`inline-block rounded-lg px-3 py-1 ${m.role === 'customer' ? 'bg-emerald-100' : m.role === 'ai1' ? 'bg-white border' : 'bg-slate-100 text-slate-500 text-xs'}`}>{m.text}</span>
              {m.choices && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {(JSON.parse(m.choices) as string[]).map((ch) => (
                    <span key={ch} className="bg-slate-100 border rounded-full px-2 py-0.5 text-[11px] text-slate-500">{ch}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* timeline */}
      <Panel title="🧭 ไทม์ไลน์การทำงาน">
        <div className="space-y-1 text-xs">
          {evts.map((e) => (
            <div key={e.id} className="flex gap-2">
              <span className="text-slate-400 w-16 shrink-0">{new Date(e.createdAt).toLocaleTimeString('th-TH')}</span>
              <span className="font-mono text-slate-500 w-14 shrink-0">{e.actor}</span>
              <span>{e.detail}</span>
            </div>
          ))}
        </div>
      </Panel>

      <style dangerouslySetInnerHTML={{ __html: `.btn{display:block;color:#fff;border-radius:.5rem;padding:.4rem .9rem;font-size:.85rem}.btn:disabled{opacity:.5}` }} />
    </main>
  );
}

function Info({ label, v }: { label: string; v: string }) {
  return <div className="bg-white rounded p-2"><div className="text-[11px] text-slate-400">{label}</div><div>{v}</div></div>;
}
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="bg-white rounded-xl p-4 shadow-sm my-3"><div className="text-sm font-semibold mb-2">{title}</div>{children}</section>;
}
