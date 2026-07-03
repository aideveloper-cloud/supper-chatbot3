'use client';
import { useEffect, useState } from 'react';

type Mode = { ai: string; line: string; threshold: number };

const ROLES = ['เจ้าของร้าน', 'แอดมิน', 'ฝ่ายขาย'];
const PERMS = [
  { key: 'view', label: 'ดูเคส/แดชบอร์ด' },
  { key: 'reply', label: 'ตอบลูกค้า/ส่งใบเสนอราคา' },
  { key: 'approve', label: 'อนุมัติราคา (เกินเกณฑ์)' },
  { key: 'price', label: 'แก้ราคา/ประเมินเอง' },
  { key: 'config', label: 'ตั้งค่าระบบ (HOOK/หมวด/BOM)' },
];
// สิทธิ์เริ่มต้นต่อบทบาท (เจ้าของ=ทุกอย่าง, แอดมิน=เกือบทุกอย่าง, ฝ่ายขาย=พื้นฐาน)
const DEFAULT: Record<string, string[]> = {
  'เจ้าของร้าน': ['view', 'reply', 'approve', 'price', 'config'],
  'แอดมิน': ['view', 'reply', 'approve', 'price'],
  'ฝ่ายขาย': ['view', 'reply'],
};

export default function Settings() {
  const [mode, setMode] = useState<Mode>();
  useEffect(() => { fetch('/api/cases', { cache: 'no-store' }).then((x) => x.json()).then((r) => setMode(r.mode)); }, []);

  return (
    <main className="max-w-3xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-4">⚙️ ตั้งค่า / สิทธิ์การใช้งาน</h1>

      {/* สถานะระบบ */}
      <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <div className="text-sm font-semibold mb-2">สถานะระบบ</div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge ok={mode?.ai === 'live'} label={`AI: ${mode?.ai || '...'}`} />
          <Badge ok={mode?.line === 'live'} label={`LINE: ${mode?.line || '...'}`} />
          <span className="px-2 py-1 rounded bg-slate-200 text-slate-700">เกณฑ์อนุมัติ: {mode?.threshold?.toLocaleString() || '...'} ฿</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">โหมด live เมื่อใส่ ANTHROPIC_API_KEY / LINE token ใน .env.local · เกณฑ์อนุมัติแก้ที่ APPROVAL_THRESHOLD</p>
      </section>

      {/* บัญชี */}
      <section className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <div className="text-sm font-semibold mb-2">บัญชีผู้ใช้</div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Field label="ชื่อผู้ใช้" value="admin" />
          <Field label="บทบาท" value="เจ้าของร้าน" />
          <Field label="อีเมล" value="[ตั้งค่า]" />
          <Field label="LINE OA" value={mode?.line === 'live' ? 'เชื่อมต่อแล้ว' : 'ยังไม่เชื่อม'} />
        </div>
        <p className="text-[11px] text-slate-400 mt-2">ระบบล็อกอินผู้ใช้จริงยังไม่เปิดใช้ — เพิ่มภายหลังได้ (ตอนนี้เปิดหน้าแอดมินได้ในเครื่อง)</p>
      </section>

      {/* สิทธิ์ตามบทบาท */}
      <section className="bg-white rounded-xl p-4 shadow-sm">
        <div className="text-sm font-semibold mb-2">สิทธิ์ตามบทบาท (Permission)</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              <th className="py-1 font-normal">สิทธิ์</th>
              {ROLES.map((r) => <th key={r} className="py-1 text-center font-normal">{r}</th>)}
            </tr>
          </thead>
          <tbody>
            {PERMS.map((p) => (
              <tr key={p.key} className="border-t">
                <td className="py-2">{p.label}</td>
                {ROLES.map((r) => (
                  <td key={r} className="text-center">{DEFAULT[r].includes(p.key) ? <span className="text-emerald-600">✓</span> : <span className="text-slate-300">–</span>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-slate-400 mt-2">ตารางสิทธิ์เริ่มต้น — เมื่อเปิดระบบล็อกอิน สามารถปรับให้แก้ไข/บันทึกได้</p>
      </section>
    </main>
  );
}

function Badge({ ok, label }: { ok?: boolean; label: string }) {
  return <span className={`px-2 py-1 rounded ${ok ? 'bg-green-200 text-green-900' : 'bg-amber-200 text-amber-900'}`}>{label}</span>;
}
function Field({ label, value }: { label: string; value: string }) {
  return <div className="bg-slate-50 rounded p-2"><div className="text-[11px] text-slate-400">{label}</div><div>{value}</div></div>;
}
