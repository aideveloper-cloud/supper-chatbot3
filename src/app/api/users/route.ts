import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession, adminSecret, canManageUsers, type Role } from '@/lib/auth';
import { listUsers, addUser, setRole, resetPassword, deleteUser } from '@/lib/users-store';

export const dynamic = 'force-dynamic';

async function requireAdmin(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, adminSecret());
  return canManageUsers(s?.role) ? s : null;
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return NextResponse.json({ ok: false, error: 'เฉพาะ administrator' }, { status: 403 });
  return NextResponse.json({ ok: true, users: listUsers() });
}

export async function POST(req: NextRequest) {
  const s = await requireAdmin(req);
  if (!s) return NextResponse.json({ ok: false, error: 'เฉพาะ administrator' }, { status: 403 });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const str = (v: unknown) => String(v ?? '');
  try {
    switch (b.action) {
      case 'add':
        return NextResponse.json({ ok: true, user: addUser(str(b.username), str(b.password), str(b.role) as Role) });
      case 'set_role':
        setRole(str(b.username), str(b.role) as Role);
        return NextResponse.json({ ok: true });
      case 'reset_password':
        resetPassword(str(b.username), str(b.password));
        return NextResponse.json({ ok: true });
      case 'delete':
        if (str(b.username) === s.username) return NextResponse.json({ ok: false, error: 'ลบบัญชีตัวเองไม่ได้' }, { status: 400 });
        deleteUser(str(b.username));
        return NextResponse.json({ ok: true });
      default:
        return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
