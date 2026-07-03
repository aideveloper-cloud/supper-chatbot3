// ───────── Admin session (HMAC-signed cookie, มี role) — ใช้ได้ทั้ง Node route และ Edge middleware ─────────
// ใช้ Web Crypto (globalThis.crypto.subtle) เพื่อให้ทำงานบน Edge runtime ของ middleware ได้
// ไม่ import fs/node-crypto ที่นี่ (ห้าม) — การแฮชรหัสผ่านอยู่ใน users-store (Node เท่านั้น)

export const SESSION_COOKIE = 'kg_admin';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 วัน

export type Role = 'administrator' | 'developer' | 'users';
export interface Session { username: string; role: Role; exp: number }

const enc = new TextEncoder();

export function adminSecret(): string { return process.env.ADMIN_SESSION_SECRET || ''; }
/** ตั้ง secret แล้วถือว่าเปิดการป้องกัน (รหัสผ่านผู้ใช้มาจาก users-store/seed) */
export function authConfigured(): boolean { return !!adminSecret(); }

async function hmacHex(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// payload เป็น ascii (username จำกัด charset, role เป็น enum) → btoa ได้ตรง ๆ
const b64 = (s: string) => btoa(s);
const unb64 = (s: string) => atob(s);

/** ออก token เซสชัน: "<payloadB64>.<hmac>" (payload = {username, role, exp}) */
export async function issueSession(secret: string, user: { username: string; role: Role }): Promise<string> {
  const payload = JSON.stringify({ username: user.username, role: user.role, exp: Date.now() + SESSION_TTL_MS });
  const p = b64(payload);
  const sig = await hmacHex(secret, p);
  return `${p}.${sig}`;
}

/** ตรวจ token → คืน Session ถ้าลายเซ็นถูก + ยังไม่หมดอายุ, ไม่งั้น null */
export async function verifySession(token: string | undefined, secret: string): Promise<Session | null> {
  if (!token || !secret) return null;
  const dot = token.indexOf('.');
  if (dot < 0) return null;
  const p = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = await hmacHex(secret, p);
  if (!safeEqual(sig, expected)) return null;
  try {
    const obj = JSON.parse(unb64(p)) as Session;
    if (!obj || typeof obj.exp !== 'number' || Date.now() > obj.exp) return null;
    return obj;
  } catch {
    return null;
  }
}

// ── สิทธิ์ตาม role ──
export const ROLE_LABEL: Record<Role, string> = {
  administrator: 'ผู้ดูแลระบบ (Administrator)',
  developer: 'นักพัฒนา (Developer)',
  users: 'ผู้ใช้งาน (Users)',
};

/** หน้า/เอพีไอ "ตั้งค่าระบบ" — administrator + developer */
export function canConfig(role?: Role): boolean { return role === 'administrator' || role === 'developer'; }
/** จัดการผู้ใช้ — administrator เท่านั้น */
export function canManageUsers(role?: Role): boolean { return role === 'administrator'; }
