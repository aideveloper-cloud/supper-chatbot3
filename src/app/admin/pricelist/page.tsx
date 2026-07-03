'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';

type Tab = 'panel' | 'post' | 'door' | 'acc';
type Group = Record<string, unknown> & { count: number };
type Match = { row: Record<string, string | number>; price: number; exact: boolean; candidates: number } | null;
type DoorMatch = { row: { section: string; height: number; width: number; productTotal: number; doorOnly?: number; withInstall: number }; exact: boolean; candidates: number } | null;

export default function PriceListAdmin() {
  const [tab, setTab] = useState<Tab>('panel');
  const [files, setFiles] = useState<{ name: string; panelRows: number }[]>([]);
  const [panel, setPanel] = useState<{ total: number; index: string; groups: Group[] }>();
  const [post, setPost] = useState<{ total: number; index: string; groups: Group[] }>();
  const [door, setDoor] = useState<{ total: number; index: string; groups: Group[] }>();
  const [acc, setAcc] = useState<{ name: string; surface: string; price: number }[]>([]);
  const [msg, setMsg] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [panelSpec, setPanelSpec] = useState({ model: 'V Shape', surface: 'Galvanized', height: '1.5', width: '2.5', wire: '5', mesh: '10' });
  const [postSpec, setPostSpec] = useState({ surface: 'Galvanized', type: 'เสากลม', size: '2', thickness: '2.3', height: '2' });
  const [doorSpec, setDoorSpec] = useState({ type: 'บานเปิด มาตรฐาน', height: '2', width: '3' });
  const [pMatch, setPMatch] = useState<Match>(null);
  const [poMatch, setPoMatch] = useState<Match>(null);
  const [dMatch, setDMatch] = useState<DoorMatch>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/pricelist', { cache: 'no-store' }).then((x) => x.json());
    setFiles(r.files || []); setPanel(r.panel); setPost(r.post); setDoor(r.door); setAcc(r.accessories || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 1800); };

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    if (!f.name.endsWith('.md')) { flash('อัปโหลดได้เฉพาะ .md'); return; }
    const content = await f.text();
    await fetch('/api/pricelist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save', name: f.name, content }) });
    if (fileInput.current) fileInput.current.value = '';
    flash(`อัปโหลด ${f.name}`); load();
  }
  async function del(name: string) {
    if (!confirm('ลบ ' + name + '?')) return;
    await fetch('/api/pricelist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', name }) });
    flash('ลบแล้ว'); load();
  }
  async function lookupPanel() {
    const r = await fetch('/api/pricelist?' + new URLSearchParams({ lookup: '1', ...panelSpec }), { cache: 'no-store' }).then((x) => x.json());
    setPMatch(r.match);
  }
  async function lookupPost() {
    const r = await fetch('/api/pricelist?' + new URLSearchParams({ lookupPost: '1', ...postSpec }), { cache: 'no-store' }).then((x) => x.json());
    setPoMatch(r.match);
  }
  async function lookupDoor() {
    const r = await fetch('/api/pricelist?' + new URLSearchParams({ lookupDoor: '1', ...doorSpec }), { cache: 'no-store' }).then((x) => x.json());
    setDMatch(r.match);
  }

  const Input = ({ k, v, on, w = 'full' }: { k: string; v: string; on: (s: string) => void; w?: string }) => (
    <label className="text-xs">{k}<input value={v} onChange={(e) => on(e.target.value)} className={`border rounded px-2 py-1 w-${w} block`} /></label>
  );

  return (
    <main className="max-w-4xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับหน้าเคส</Link>
      <div className="flex items-center justify-between mt-2 mb-1">
        <h1 className="text-xl font-bold">📋 ราคาแผง / เสา / อุปกรณ์</h1>
        {msg && <span className="text-emerald-600 text-sm">{msg}</span>}
      </div>
      <p className="text-sm text-slate-600 mb-3">อัปโหลด .md → ระบบสร้าง index + lookup ให้ AI · แผง {panel?.total ?? 0} · เสา {post?.total ?? 0} · ประตู {door?.total ?? 0} · อุปกรณ์ {acc.length}</p>

      {/* upload */}
      <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <label className="bg-emerald-600 text-white rounded px-4 py-2 text-sm cursor-pointer inline-block">⬆️ อัปโหลดไฟล์ราคา .md
          <input ref={fileInput} type="file" accept=".md" onChange={onUpload} className="hidden" />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((f) => <span key={f.name} className="bg-slate-100 rounded px-2 py-1 text-xs flex items-center gap-2">📄 {f.name} <button onClick={() => del(f.name)} className="text-red-500">×</button></span>)}
        </div>
      </section>

      <div className="flex gap-2 mb-4">
        {(['panel', 'post', 'door', 'acc'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`rounded px-4 py-1.5 text-sm ${tab === t ? 'bg-slate-800 text-white' : 'bg-slate-200'}`}>{t === 'panel' ? '🧱 ค่าแผง' : t === 'post' ? '🪵 ค่าเสา' : t === 'door' ? '🚪 ประตู' : '🔩 ค่าอุปกรณ์'}</button>
        ))}
      </div>

      {tab === 'panel' && (
        <>
          <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
            <div className="text-sm font-semibold mb-2">🔎 ค้นราคาแผง</div>
            <div className="grid grid-cols-3 gap-2">
              <Input k="รุ่น" v={panelSpec.model} on={(s) => setPanelSpec({ ...panelSpec, model: s })} />
              <Input k="ผิว" v={panelSpec.surface} on={(s) => setPanelSpec({ ...panelSpec, surface: s })} />
              <Input k="สูง m" v={panelSpec.height} on={(s) => setPanelSpec({ ...panelSpec, height: s })} />
              <Input k="กว้าง m" v={panelSpec.width} on={(s) => setPanelSpec({ ...panelSpec, width: s })} />
              <Input k="ลวด mm" v={panelSpec.wire} on={(s) => setPanelSpec({ ...panelSpec, wire: s })} />
              <Input k="ตา" v={panelSpec.mesh} on={(s) => setPanelSpec({ ...panelSpec, mesh: s })} />
            </div>
            <button onClick={lookupPanel} className="bg-slate-800 text-white rounded px-4 py-1.5 text-sm mt-2">ค้นราคา</button>
            {pMatch && <div className="mt-2 bg-emerald-50 border border-emerald-100 rounded p-2 text-sm">💰 <b>{pMatch.price.toLocaleString()} บาท/แผง</b> {pMatch.exact ? '(ตรงสเปก)' : '(ใกล้สุด)'}<br /><span className="text-xs text-slate-600">{pMatch.row.model} · {pMatch.row.surface} · สูง {pMatch.row.height} · กว้าง {pMatch.row.width} · ลวด {pMatch.row.wire} · ตา {pMatch.row.mesh}</span></div>}
          </section>
          <IndexBox title={`Index ค่าแผง (${panel?.groups.length ?? 0} กลุ่ม)`} text={panel?.index || ''} />
        </>
      )}

      {tab === 'post' && (
        <>
          <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
            <div className="text-sm font-semibold mb-2">🔎 ค้นราคาเสา</div>
            <div className="grid grid-cols-3 gap-2">
              <Input k="ผิว" v={postSpec.surface} on={(s) => setPostSpec({ ...postSpec, surface: s })} />
              <Input k="ชนิดเสา" v={postSpec.type} on={(s) => setPostSpec({ ...postSpec, type: s })} />
              <Input k="ขนาด" v={postSpec.size} on={(s) => setPostSpec({ ...postSpec, size: s })} />
              <Input k="หนา mm" v={postSpec.thickness} on={(s) => setPostSpec({ ...postSpec, thickness: s })} />
              <Input k="สูง m" v={postSpec.height} on={(s) => setPostSpec({ ...postSpec, height: s })} />
            </div>
            <button onClick={lookupPost} className="bg-slate-800 text-white rounded px-4 py-1.5 text-sm mt-2">ค้นราคา</button>
            {poMatch && <div className="mt-2 bg-emerald-50 border border-emerald-100 rounded p-2 text-sm">💰 <b>{poMatch.price.toLocaleString()} บาท/ต้น</b> {poMatch.exact ? '(ตรงสเปก)' : '(ใกล้สุด)'}<br /><span className="text-xs text-slate-600">{poMatch.row.surface} · {poMatch.row.type} · ขนาด {poMatch.row.size} · หนา {poMatch.row.thickness} · สูง {poMatch.row.height}</span></div>}
          </section>
          <IndexBox title={`Index ค่าเสา (${post?.groups.length ?? 0} กลุ่ม)`} text={post?.index || ''} />
        </>
      )}

      {tab === 'door' && (
        <>
          <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
            <div className="text-sm font-semibold mb-2">🔎 ค้นราคาประตู</div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs col-span-3 md:col-span-1">ประเภท
                <select value={doorSpec.type} onChange={(e) => setDoorSpec({ ...doorSpec, type: e.target.value })} className="border rounded px-2 py-1 w-full block">
                  <option>บานเปิด มาตรฐาน</option>
                  <option>บานเปิด modern</option>
                  <option>บานเลื่อน มาตรฐาน</option>
                  <option>บานเลื่อน modern</option>
                </select>
              </label>
              <Input k="สูง m" v={doorSpec.height} on={(s) => setDoorSpec({ ...doorSpec, height: s })} />
              <Input k="กว้าง m" v={doorSpec.width} on={(s) => setDoorSpec({ ...doorSpec, width: s })} />
            </div>
            <button onClick={lookupDoor} className="bg-slate-800 text-white rounded px-4 py-1.5 text-sm mt-2">ค้นราคา</button>
            {dMatch && (
              <div className="mt-2 bg-emerald-50 border border-emerald-100 rounded p-2 text-sm">
                <div className="text-xs text-slate-600 mb-1">{dMatch.row.section} · สูง {dMatch.row.height} × กว้าง {dMatch.row.width} {dMatch.exact ? '(ตรงสเปก)' : '(ใกล้สุด)'}</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {dMatch.row.doorOnly != null && <div className="bg-white rounded p-1"><div className="text-[10px] text-slate-400">เฉพาะบาน</div><b>{dMatch.row.doorOnly.toLocaleString()}</b></div>}
                  <div className="bg-white rounded p-1"><div className="text-[10px] text-slate-400">เฉพาะสินค้า</div><b className="text-emerald-700">{dMatch.row.productTotal.toLocaleString()}</b></div>
                  <div className="bg-white rounded p-1"><div className="text-[10px] text-slate-400">รวมติดตั้ง</div><b>{dMatch.row.withInstall.toLocaleString()}</b></div>
                </div>
              </div>
            )}
          </section>
          <IndexBox title={`Index ประตู (${door?.groups.length ?? 0} กลุ่ม)`} text={door?.index || ''} />
        </>
      )}

      {tab === 'acc' && (
        <section className="bg-white rounded-xl p-4 shadow-sm">
          <div className="text-sm font-semibold mb-2">🔩 ค่าอุปกรณ์ ({acc.length})</div>
          <table className="w-full text-sm">
            <tbody>{acc.map((a, i) => <tr key={i} className="border-b"><td className="py-1.5">{a.name}</td><td className="text-right font-medium">{a.price.toLocaleString()} บาท</td></tr>)}</tbody>
          </table>
        </section>
      )}
    </main>
  );
}

function IndexBox({ title, text }: { title: string; text: string }) {
  return (
    <section className="bg-white rounded-xl p-4 shadow-sm">
      <div className="text-sm font-semibold mb-2">🗂 {title}</div>
      <pre className="text-[11px] whitespace-pre-wrap bg-slate-50 rounded p-3 max-h-96 overflow-auto">{text}</pre>
    </section>
  );
}
