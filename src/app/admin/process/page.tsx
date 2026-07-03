'use client';
import Link from 'next/link';

const ITEMS = [
  { href: '/admin/hooks', icon: '💬', label: 'HOOK', desc: 'ข้อความทักทายแรกที่บอทใช้' },
  { href: '/admin/categories', icon: '🗂️', label: 'หมวดสินค้า', desc: 'ปุ่มเลือกหมวด + คีย์เวิร์ด' },
  { href: '/admin/qualify', icon: '📝', label: 'คำถาม QUALIFY', desc: 'ชุดคำถามเก็บข้อมูลต่อหมวด' },
  { href: '/admin/bom', icon: '🧱', label: 'BOM', desc: 'สูตรคำนวณ 3 หมวด (ตาข่าย/ตะแกรง/ประตู)' },
  { href: '/admin/price', icon: '💲', label: 'ราคา / QC', desc: 'กฎคิดราคา/ตรวจราคา (ล็อก)' },
  { href: '/admin/pricelist', icon: '📑', label: 'ราคาแผง / เสา / อุปกรณ์', desc: 'ตารางราคา + index + lookup' },
  { href: '/admin/quotation', icon: '📄', label: 'ออกใบเสนอราคา', desc: 'แม่แบบข้อความ + สร้าง text (PNG/อัปโหลด เร็วๆนี้)' },
  { href: '/admin/learning', icon: '🎓', label: 'Chatbot Q&A / สอน AI', desc: 'Q&A มาตรฐานแยกตามหมวด + คำถามที่บอทตอบไม่ได้' },
];

export default function ProcessHub() {
  return (
    <main className="max-w-4xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-1">🛠️ Process — จัดการระบบ</h1>
      <p className="text-sm text-slate-600 mb-4">ตั้งค่าแต่ละขั้นของ flow การทำงาน รวมไว้ที่นี่ที่เดียว</p>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href} className="bg-white rounded-xl p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition border border-transparent hover:border-indigo-200">
            <div className="text-3xl">{it.icon}</div>
            <div className="text-sm font-semibold mt-2">{it.label}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{it.desc}</div>
          </Link>
        ))}
      </div>
    </main>
  );
}
