import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

/* ───────── ฐานข้อมูลฝังในเว็บ (embedded SQLite) ─────────
 * ไฟล์เดียว data/chatbot.db — ไม่ต้องมี DB server แยก
 * เก็บ cases / messages / events                                   */

const DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DIR, 'chatbot.db');

let _db: Database.Database | null = null;

export function db(): Database.Database {
  if (_db) return _db;
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
  const d = new Database(DB_PATH);
  d.pragma('journal_mode = WAL');
  init(d);
  _db = d;
  return d;
}

function init(d: Database.Database) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      lineUserId TEXT,
      status TEXT,
      intakeStage TEXT DEFAULT 'hook',
      category TEXT DEFAULT '',
      productQuery TEXT DEFAULT '',
      productCode TEXT,
      matchConfidence REAL DEFAULT 0,
      quantity REAL DEFAULT 0,
      unit TEXT DEFAULT '',
      customerName TEXT DEFAULT '',
      contact TEXT DEFAULT '',
      province TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      infoComplete INTEGER DEFAULT 0,
      answers TEXT,
      pendingField TEXT,
      leadScore REAL,
      leadTier TEXT,
      leadReason TEXT,
      bomJson TEXT,
      total REAL,
      needsApproval INTEGER DEFAULT 0,
      quoteNo TEXT,
      quoteMd TEXT,
      lineMessage TEXT,
      qcPass INTEGER,
      qcIssues TEXT,
      createdAt TEXT,
      updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      caseId TEXT,
      role TEXT,
      text TEXT,
      choices TEXT,
      images TEXT,
      createdAt TEXT
    );
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      caseId TEXT,
      type TEXT,
      detail TEXT,
      actor TEXT,
      createdAt TEXT
    );
    CREATE TABLE IF NOT EXISTS line_events (
      id TEXT PRIMARY KEY,
      createdAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_msg_case ON messages(caseId);
    CREATE INDEX IF NOT EXISTS idx_evt_case ON events(caseId);
  `);
  // migration เผื่อฐานข้อมูลเดิมที่สร้างก่อนเพิ่มคอลัมน์
  ensureColumn(d, 'cases', 'intakeStage', "TEXT DEFAULT 'hook'");
  ensureColumn(d, 'cases', 'category', "TEXT DEFAULT ''");
  ensureColumn(d, 'cases', 'answers', 'TEXT');
  ensureColumn(d, 'cases', 'pendingField', 'TEXT');
  ensureColumn(d, 'cases', 'quoteSentAt', 'TEXT');
  ensureColumn(d, 'cases', 'followupSentAt', 'TEXT');
  ensureColumn(d, 'messages', 'choices', 'TEXT');
  ensureColumn(d, 'messages', 'images', 'TEXT');
}

function ensureColumn(d: Database.Database, table: string, col: string, decl: string) {
  const cols = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === col)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${decl}`);
}

export const now = () => new Date().toISOString();
export const uid = (p = '') =>
  p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
