import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession, adminSecret, authConfigured, canConfig, canManageUsers } from '@/lib/auth';

// ───────── ป้องกัน + แบ่งสิทธิ์ตาม role สำหรับ /admin/* และ /api/* ─────────
// LINE webhook ป้องกันด้วยลายเซ็น (x-line-signature) + auth ใช้ตอนยังไม่ล็อกอิน
const OPEN_API = ['/api/line/webhook', '/api/auth'];

// หน้า/เอพีไอ "จัดการผู้ใช้" → administrator เท่านั้น
const ADMIN_ONLY = ['/admin/users', '/api/users'];
// หน้า/เอพีไอ "ตั้งค่าระบบ" → administrator + developer
const CONFIG_ONLY = [
  '/admin/process', '/admin/hooks', '/admin/categories', '/admin/qualify', '/admin/bom', '/admin/price', '/admin/pricelist', '/admin/quotation', '/admin/settings', '/admin/bot-settings',
  '/api/categories', '/api/hooks', '/api/qualify', '/api/bom', '/api/price', '/api/pricelist', '/api/quotation', '/api/bot-settings',
];
const hit = (pathname: string, list: string[]) => list.some((p) => pathname === p || pathname.startsWith(p + '/'));

export async function middleware(req: NextRequest) {
  const { pathname, hostname } = req.nextUrl;

  if (pathname === '/admin/login') return NextResponse.next();
  if (OPEN_API.some((p) => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();

  const isApi = pathname.startsWith('/api/');
  const isAdmin = pathname.startsWith('/admin');
  if (!isApi && !isAdmin) return NextResponse.next();

  // ยังไม่ตั้ง secret → อนุญาตเฉพาะ localhost (dev) · โดเมนจริง = ล็อก
  if (!authConfigured()) {
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return NextResponse.next();
    if (isApi) return NextResponse.json({ ok: false, error: 'ยังไม่ได้ตั้ง ADMIN_SESSION_SECRET' }, { status: 503 });
    return new NextResponse('ยังไม่ได้ตั้งค่าความปลอดภัย (ADMIN_SESSION_SECRET)', { status: 503 });
  }

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, adminSecret());
  if (!session) {
    if (isApi) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
    const url = req.nextUrl.clone(); url.pathname = '/admin/login'; url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  // ── ตรวจสิทธิ์ตาม role ──
  const denied = (msg: string) => {
    if (isApi) return NextResponse.json({ ok: false, error: msg }, { status: 403 });
    const url = req.nextUrl.clone(); url.pathname = '/admin'; url.search = '?denied=1';
    return NextResponse.redirect(url);
  };
  if (hit(pathname, ADMIN_ONLY) && !canManageUsers(session.role)) return denied('เฉพาะ administrator');
  if (hit(pathname, CONFIG_ONLY) && !canConfig(session.role)) return denied('เฉพาะ administrator/developer');

  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*', '/api/:path*'] };
