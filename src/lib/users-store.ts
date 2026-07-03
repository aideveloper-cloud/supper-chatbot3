import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Role } from './auth';

// ───────── ผู้ใช้ระบบ + รหัสผ่าน (เก็บใน data/users.json, แฮชแบบ salt+scrypt) ─────────
const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'users.json');
const ROLES: Role[] = ['administrator', 'developer', 'users'];

export interface User { username: string; salt: string; hash: string; role: Role; createdAt: number; updatedAt?: number }
export interface UserView { username: string; role: Role; createdAt: number }

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }
function read(): User[] { ensure(); try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) as User[]; } catch { return []; } }
function write(list: User[]) { ensure(); fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8'); }

const normName = (u: string) => String(u || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
function hashPw(password: string, salt: string) { return crypto.scryptSync(password, salt, 64).toString('hex'); }
function makeHash(password: string) { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hashPw(password, salt) }; }

/** ครั้งแรกที่ยังไม่มีผู้ใช้ → สร้าง admin เริ่มต้นจาก ADMIN_PASSWORD (หรือ kgarden2026) */
export function ensureSeed(): void {
  const list = read();
  if (list.length) return;
  const pw = process.env.ADMIN_PASSWORD || 'kgarden2026';
  const { salt, hash } = makeHash(pw);
  write([{ username: 'admin', salt, hash, role: 'administrator', createdAt: Date.now() }]);
}

export function listUsers(): UserView[] {
  ensureSeed();
  return read().map((u) => ({ username: u.username, role: u.role, createdAt: u.createdAt }));
}

/** ตรวจ user/password → คืนข้อมูลผู้ใช้ (ไม่รวมแฮช) ถ้าถูกต้อง */
export function verifyCredentials(username: string, password: string): { username: string; role: Role } | null {
  ensureSeed();
  const u = read().find((x) => x.username === normName(username));
  if (!u) return null;
  const h = hashPw(String(password || ''), u.salt);
  // เทียบแบบ constant-time
  if (h.length !== u.hash.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(h), Buffer.from(u.hash))) return null;
  return { username: u.username, role: u.role };
}

export function addUser(username: string, password: string, role: Role): UserView {
  ensureSeed();
  const name = normName(username);
  if (!name) throw new Error('ชื่อผู้ใช้ไม่ถูกต้อง (a-z 0-9 . _ - เท่านั้น)');
  if (!password || password.length < 4) throw new Error('รหัสผ่านอย่างน้อย 4 ตัว');
  if (!ROLES.includes(role)) throw new Error('role ไม่ถูกต้อง');
  const list = read();
  if (list.some((u) => u.username === name)) throw new Error('มีชื่อผู้ใช้นี้แล้ว');
  const { salt, hash } = makeHash(password);
  list.push({ username: name, salt, hash, role, createdAt: Date.now() });
  write(list);
  return { username: name, role, createdAt: Date.now() };
}

export function setRole(username: string, role: Role): void {
  if (!ROLES.includes(role)) throw new Error('role ไม่ถูกต้อง');
  const list = read();
  const u = list.find((x) => x.username === normName(username));
  if (!u) throw new Error('ไม่พบผู้ใช้');
  // กันลบ administrator คนสุดท้าย
  if (u.role === 'administrator' && role !== 'administrator' && list.filter((x) => x.role === 'administrator').length <= 1)
    throw new Error('ต้องมี administrator อย่างน้อย 1 คน');
  u.role = role; u.updatedAt = Date.now();
  write(list);
}

export function resetPassword(username: string, password: string): void {
  if (!password || password.length < 4) throw new Error('รหัสผ่านอย่างน้อย 4 ตัว');
  const list = read();
  const u = list.find((x) => x.username === normName(username));
  if (!u) throw new Error('ไม่พบผู้ใช้');
  const { salt, hash } = makeHash(password);
  u.salt = salt; u.hash = hash; u.updatedAt = Date.now();
  write(list);
}

export function deleteUser(username: string): void {
  const list = read();
  const u = list.find((x) => x.username === normName(username));
  if (!u) return;
  if (u.role === 'administrator' && list.filter((x) => x.role === 'administrator').length <= 1)
    throw new Error('ลบ administrator คนสุดท้ายไม่ได้');
  write(list.filter((x) => x.username !== normName(username)));
}
