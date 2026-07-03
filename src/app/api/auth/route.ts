import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, issueSession, verifySession, adminSecret, authConfigured } from '@/lib/auth';
import { verifyCredentials } from '@/lib/users-store';

export const dynamic = 'force-dynamic';

// ดูผู้ใช้ที่ล็อกอินอยู่ (ให้ UI รู้ role)
export async function GET(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, adminSecret());
  if (!s) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, user: { username: s.username, role: s.role } });
}

// เข้าสู่ระบบ: POST { username, password }
export async function POST(req: NextRequest) {
  if (!authConfigured()) {
    return NextResponse.json({ ok: false, error: 'ยังไม่ได้ตั้ง ADMIN_SESSION_SECRET ใน .env.local' }, { status: 503 });
  }
  let username = '', password = '';
  try { const b = await req.json(); username = String(b.username || ''); password = String(b.password || ''); } catch { /* ignore */ }
  const u = verifyCredentials(username, password);
  if (!u) return NextResponse.json({ ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
  const token = await issueSession(adminSecret(), u);
  const res = NextResponse.json({ ok: true, user: { username: u.username, role: u.role } });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
    path: '/', maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}

// ออกจากระบบ
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
