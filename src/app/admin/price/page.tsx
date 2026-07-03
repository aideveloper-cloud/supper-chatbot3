'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';

type Rule = { key: string; label: string; content: string; custom: boolean };
type Kind = 'checker' | 'qc';
type Heading = { level: number; text: string };

function headings(content: string): Heading[] {
  return content.split('\n')
    .map((l) => l.match(/^(#{1,6})\s+(.+)/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ level: m[1].length, text: m[2].trim() }));
}

export default function PriceAdmin() {
  const [kind, setKind] = useState<Kind>('checker');
  const [rules, setRules] = useState<Rule[]>([]);

  const load = useCallback(async (k: Kind) => {
    const r = await fetch('/api/price?kind=' + k, { cache: 'no-store' }).then((x) => x.json());
    setRules(r.rules || []);
  }, []);
  useEffect(() => { load(kind); }, [kind, load]);

  return (
    <main className="max-w-3xl mx-auto p-5">
      <Link href="/admin" className="text-sm text-blue-600">← กลับหน้าเคส</Link>
      <h1 className="text-xl font-bold mt-2 mb-1">💲 Price Checker / Price QC <span className="text-sm font-normal text-slate-400">🔒 ล็อกไว้</span></h1>
      <p className="text-sm text-slate-600 mb-4">ล็อกตายตัว — แสดงเฉพาะ “โครงหัวข้อ” ของแต่ละหมวด (ไม่โชว์ค่า/ตัวเลข) · แก้ที่ไฟล์โดยทีมพัฒนา</p>

      <div className="flex gap-2 mb-4">
        <button onClick={() => setKind('checker')} className={`rounded px-4 py-1.5 text-sm ${kind === 'checker' ? 'bg-slate-800 text-white' : 'bg-slate-200'}`}>🧮 Price Checker</button>
        <button onClick={() => setKind('qc')} className={`rounded px-4 py-1.5 text-sm ${kind === 'qc' ? 'bg-slate-800 text-white' : 'bg-slate-200'}`}>✅ Price QC Agent</button>
      </div>

      <div className="space-y-3">
        {rules.map((r) => {
          const hs = headings(r.content);
          const main = hs.find((h) => h.level === 1);
          const subs = hs.filter((h) => h.level >= 2);
          return (
            <section key={r.key} className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-bold">{r.label}</div>
                <span className="text-xs text-slate-400">🔒 ล็อก</span>
              </div>
              {/* หัวข้อหลัก */}
              {main && <div className="text-xs text-slate-500 mb-1">▸ {main.text}</div>}
              {/* index หัวข้อย่อย */}
              {subs.length > 0 ? (
                <ul className="text-xs text-slate-600 space-y-0.5">
                  {subs.map((h, i) => (
                    <li key={i} style={{ paddingLeft: (h.level - 2) * 14 }} className="flex gap-1">
                      <span className="text-slate-300">{h.level === 2 ? '•' : '–'}</span> {h.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-[11px] text-slate-300">— ไม่มีหัวข้อย่อย —</div>
              )}
            </section>
          );
        })}
        {rules.length === 0 && <div className="text-slate-400 text-sm text-center py-6">—</div>}
      </div>
    </main>
  );
}
