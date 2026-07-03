'use client';
import { useEffect, useState, useCallback } from 'react';

type Role = 'administrator' | 'developer' | 'users';
interface UserView { username: string; role: Role; createdAt: number }

const ROLES: { value: Role; label: string; desc: string }[] = [
  { value: 'administrator', label: 'Administrator', desc: 'ทุกอย่าง + จัดการผู้ใช้' },
  { value: 'developer', label: 'Developer', desc: 'ตั้งค่าระบบทั้งหมด (ไม่จัดการผู้ใช้)' },
  { value: 'users', label: 'Users', desc: 'แดชบอร์ด / เคส / สอน AI เท่านั้น' },
];
const ROLE_COLOR: Record<Role, string> = { administrator: 'bg-rose-100 text-rose-700', developer: 'bg-indigo-100 text-indigo-700', users: 'bg-emerald-100 text-emerald-700' };

export default function UsersPage() {
  const [users, setUsers] = useState<UserView[]>([]);
  const [add, setAdd] = useState<{ username: string; password: string; role: Role }>({ username: '', password: '', role: 'users' });
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const r = await fetch('/api/users').then((x) => x.json());
    if (r.ok) setUsers(r.users); else setMsg('❌ ' + (r.error || 'โหลดไม่ได้'));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((x) => x.json());
    if (!r.ok) { setMsg('❌ ' + (r.error || 'ผิดพลาด')); return false; }
    await load();
    return true;
  }

  async function addUser() {
    if (!add.username.trim() || !add.password.trim()) { setMsg('กรอกชื่อผู้ใช้ + รหัสผ่าน'); return; }
    if (await post({ action: 'add', ...add })) { setAdd({ username: '', password: '', role: 'users' }); setMsg('✅ เพิ่มผู้ใช้แล้ว'); }
  }
  async function changeRole(username: string, role: Role) { if (await post({ action: 'set_role', username, role })) setMsg('✅ เปลี่ยนสิทธิ์แล้ว'); }
  async function resetPw(username: string) {
    const pw = prompt(`ตั้งรหัสผ่านใหม่ของ "${username}" (อย่างน้อย 4 ตัว)`);
    if (pw && await post({ action: 'reset_password', username, password: pw })) setMsg('✅ รีเซ็ตรหัสผ่านแล้ว');
  }
  async function del(username: string) {
    if (confirm(`ลบผู้ใช้ "${username}"?`) && await post({ action: 'delete', username })) setMsg('✅ ลบแล้ว');
  }

  return (
    <main className="max-w-3xl mx-auto p-5">
      <h1 className="text-xl font-bold mb-1">👥 จัดการผู้ใช้</h1>
      <p className="text-sm text-slate-600 mb-4">เพิ่ม/แก้สิทธิ์/รีเซ็ตรหัสผ่านของผู้เข้าใช้ระบบ (เฉพาะ Administrator)</p>
      {msg && <div className="mb-3 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">{msg}</div>}

      {/* เพิ่มผู้ใช้ */}
      <section className="mb-6 bg-white rounded-xl p-4 shadow-sm border">
        <h2 className="font-semibold mb-2 text-sm">➕ เพิ่มผู้ใช้</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input placeholder="ชื่อผู้ใช้ (a-z 0-9 . _ -)" value={add.username} onChange={(e) => setAdd({ ...add, username: e.target.value })} className="border rounded-lg p-2 text-sm" />
          <input type="password" placeholder="รหัสผ่าน" value={add.password} onChange={(e) => setAdd({ ...add, password: e.target.value })} className="border rounded-lg p-2 text-sm" />
          <select value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value as Role })} className="border rounded-lg p-2 text-sm">
            {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
          <button onClick={addUser} className="bg-indigo-600 text-white text-sm rounded-lg px-4 py-2 hover:bg-indigo-700">เพิ่ม</button>
        </div>
        <div className="text-[11px] text-slate-400 mt-1">{ROLES.find((r) => r.value === add.role)?.desc}</div>
      </section>

      {/* รายชื่อผู้ใช้ */}
      <section>
        <h2 className="font-semibold mb-2 text-sm">รายชื่อผู้ใช้ ({users.length})</h2>
        {loading ? <div className="text-sm text-slate-400">กำลังโหลด…</div> : (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u.username} className="bg-white rounded-xl p-3 shadow-sm border flex flex-wrap items-center gap-2 justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">👤 {u.username}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${ROLE_COLOR[u.role]}`}>{u.role}</span>
                </div>
                <div className="flex items-center gap-2">
                  <select value={u.role} onChange={(e) => changeRole(u.username, e.target.value as Role)} className="border rounded-lg p-1.5 text-xs">
                    {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  <button onClick={() => resetPw(u.username)} className="text-xs text-indigo-600 hover:underline">รีเซ็ตรหัส</button>
                  <button onClick={() => del(u.username)} className="text-xs text-rose-500 hover:underline">ลบ</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
