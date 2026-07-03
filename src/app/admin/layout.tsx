'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const MANAGE_PATHS = ['/admin/hooks', '/admin/categories', '/admin/qualify', '/admin/bom', '/admin/price', '/admin/pricelist', '/admin/quotation'];
// หน้าย่อยที่อยู่ภายใต้ Process → แสดงปุ่มกลับหน้า Process
const PROCESS_SUBPAGES = [...MANAGE_PATHS, '/admin/learning'];

type Role = 'administrator' | 'developer' | 'users';
const ROLE_LABEL: Record<Role, string> = { administrator: 'Administrator', developer: 'Developer', users: 'Users' };
const ROLE_COLOR: Record<Role, string> = { administrator: 'bg-rose-100 text-rose-700', developer: 'bg-indigo-100 text-indigo-700', users: 'bg-emerald-100 text-emerald-700' };

interface NavItem { href: string; icon: string; label: string; need?: 'config' | 'admin' }
const MAIN: NavItem[] = [
  { href: '/admin/dashboard', icon: '📊', label: 'แดชบอร์ด' },
  { href: '/admin', icon: '📋', label: 'รายการเคส' },
  { href: '/admin/inbox', icon: '💬', label: 'รายการตอบ' },
  { href: '/admin/journey', icon: '🛤️', label: 'เส้นทางลูกค้า' },
  { href: '/admin/bot-settings', icon: '🤖', label: 'ตั้งค่าบอท', need: 'config' },
  { href: '/admin/playground', icon: '🧪', label: 'ทดลองคุย' },
  { href: '/admin/learning', icon: '🎓', label: 'สอน AI' },
  { href: '/admin/images', icon: '🖼️', label: 'คลังรูป' },
  { href: '/admin/process', icon: '🛠️', label: 'Process', need: 'config' },
  { href: '/admin/users', icon: '👥', label: 'จัดการผู้ใช้', need: 'admin' },
  { href: '/admin/settings', icon: '⚙️', label: 'ตั้งค่า / สิทธิ์', need: 'config' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<{ username: string; role: Role } | null>(null);

  useEffect(() => {
    if (path === '/admin/login') return;
    fetch('/api/auth').then((r) => r.json()).then((j) => { if (j.ok) setMe(j.user); }).catch(() => {});
  }, [path]);

  if (path === '/admin/login') return <>{children}</>;

  const logout = async () => { await fetch('/api/auth', { method: 'DELETE' }); router.push('/admin/login'); router.refresh(); };
  const role = me?.role;
  const canConfig = role === 'administrator' || role === 'developer';
  const canAdmin = role === 'administrator';
  const allowed = (it: NavItem) => !it.need || (it.need === 'config' && canConfig) || (it.need === 'admin' && canAdmin);

  const isActive = (href: string) => {
    if (href === '/admin') return path === '/admin';
    if (href === '/admin/process') return path === '/admin/process' || MANAGE_PATHS.some((p) => path.startsWith(p));
    return path === href || path.startsWith(href + '/');
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      <aside className="w-52 shrink-0 bg-white border-r border-slate-200 p-3 sticky top-0 h-screen overflow-auto flex flex-col">
        <div className="font-bold text-sm px-2 py-3 flex items-center gap-2">🤖 Super Chatbot</div>
        <nav className="space-y-1">
          {MAIN.filter(allowed).map((m) => (
            <Link key={m.href} href={m.href} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition ${isActive(m.href) ? 'bg-indigo-600 text-white font-medium' : 'text-slate-600 hover:bg-slate-100'}`}>
              <span>{m.icon}</span> {m.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto pt-3 border-t">
          {me && (
            <div className="px-2 mb-2">
              <div className="text-sm font-medium truncate">👤 {me.username}</div>
              <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full ${ROLE_COLOR[me.role]}`}>{ROLE_LABEL[me.role]}</span>
            </div>
          )}
          <button onClick={logout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition">
            <span>🚪</span> ออกจากระบบ
          </button>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        {PROCESS_SUBPAGES.some((p) => path === p || path.startsWith(p + '/')) && (
          <div className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-slate-200 px-5 py-2">
            <Link href="/admin/process" className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:text-indigo-800 font-medium">
              ← กลับหน้า Process
            </Link>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
