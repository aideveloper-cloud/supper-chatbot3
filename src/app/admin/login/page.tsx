'use client';
import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next') || '/admin/dashboard';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const j = await r.json();
      if (r.ok && j.ok) { router.push(next); router.refresh(); }
      else setError(j.error || 'เข้าสู่ระบบไม่สำเร็จ');
    } catch {
      setError('เชื่อมต่อไม่ได้');
    } finally { setBusy(false); }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a' }}>
      <form onSubmit={submit} style={{ background: '#fff', padding: 32, borderRadius: 16, width: 340, boxShadow: '0 10px 40px rgba(0,0,0,.3)' }}>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>เข้าสู่ระบบผู้ดูแล</h1>
        <p style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>K Garden Super Chatbot — Admin</p>
        <input
          type="text" value={username} onChange={(e) => setUsername(e.target.value)}
          placeholder="ชื่อผู้ใช้ (username)" autoFocus autoCapitalize="off"
          style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 15, marginBottom: 10 }}
        />
        <input
          type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="รหัสผ่าน"
          style={{ width: '100%', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 15, marginBottom: 12 }}
        />
        {error && <div style={{ color: '#dc2626', fontSize: 13, marginBottom: 12 }}>{error}</div>}
        <button type="submit" disabled={busy || !password || !username}
          style={{ width: '100%', padding: '10px 12px', background: busy ? '#94a3b8' : '#0ea5e9', color: '#fff', border: 0, borderRadius: 10, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
          {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense fallback={null}><LoginForm /></Suspense>;
}
