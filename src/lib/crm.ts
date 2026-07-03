import { db, now, uid } from './db';
import type { CaseRow, CaseStatus, MessageRow, EventRow } from './types';

// ───────── จัดการเคส / ข้อความ / เหตุการณ์ ใน CRM ─────────

export function createCase(lineUserId: string): CaseRow {
  const id = uid('C');
  const t = now();
  db().prepare(
    `INSERT INTO cases (id, lineUserId, status, createdAt, updatedAt)
     VALUES (?, ?, 'intake', ?, ?)`,
  ).run(id, lineUserId, t, t);
  logEvent(id, 'case_created', `เปิดเคสจาก LINE user ${lineUserId}`, 'program');
  return getCase(id)!;
}

export function getCase(id: string): CaseRow | undefined {
  return db().prepare('SELECT * FROM cases WHERE id = ?').get(id) as CaseRow | undefined;
}

/** เคสล่าสุดที่ยังคุยอยู่ (intake) ของ user คนนี้ — ถ้าไม่มีก็เปิดใหม่ */
export function getOrCreateActiveCase(lineUserId: string): CaseRow {
  const row = db().prepare(
    `SELECT * FROM cases WHERE lineUserId = ? AND status IN (
       'intake','scoring','product_gate','pricing','price_qc','drafting','sending',
       'await_contact','await_price_review','await_qc_fix','await_approval'
     )
     ORDER BY createdAt DESC LIMIT 1`,
  ).get(lineUserId) as CaseRow | undefined;
  return row ?? createCase(lineUserId);
}

/** เคสล่าสุดของ user คนนี้ (ทุกสถานะ) — ใช้ผูกข้อความ "ได้เจ้าอื่นแล้ว" กับเคสเดิม ไม่เปิดใหม่ */
export function getLatestCase(lineUserId: string): CaseRow | undefined {
  return db().prepare(
    'SELECT * FROM cases WHERE lineUserId = ? ORDER BY createdAt DESC LIMIT 1',
  ).get(lineUserId) as CaseRow | undefined;
}

export function updateCase(id: string, patch: Partial<CaseRow>) {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const vals = keys.map((k) => (patch as Record<string, unknown>)[k]);
  db().prepare(`UPDATE cases SET ${set}, updatedAt = ? WHERE id = ?`).run(...vals, now(), id);
}

export function setStatus(id: string, status: CaseStatus, detail = '', actor = 'program') {
  updateCase(id, { status });
  logEvent(id, 'status', `→ ${status}${detail ? ': ' + detail : ''}`, actor);
}

export function listCases(): CaseRow[] {
  return db().prepare('SELECT * FROM cases ORDER BY updatedAt DESC').all() as CaseRow[];
}

export function addMessage(caseId: string, role: MessageRow['role'], text: string, choices?: string[], images?: string[]) {
  db().prepare(
    'INSERT INTO messages (id, caseId, role, text, choices, images, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(uid('M'), caseId, role, text,
    choices && choices.length ? JSON.stringify(choices) : null,
    images && images.length ? JSON.stringify(images) : null,
    now());
}

export function setIntakeStage(id: string, stage: import('./types').IntakeStage) {
  db().prepare('UPDATE cases SET intakeStage = ?, updatedAt = ? WHERE id = ?').run(stage, now(), id);
}

export function getMessages(caseId: string): MessageRow[] {
  return db().prepare(
    'SELECT * FROM messages WHERE caseId = ? ORDER BY createdAt ASC',
  ).all(caseId) as MessageRow[];
}

export function logEvent(caseId: string, type: string, detail: string, actor: string) {
  db().prepare(
    'INSERT INTO events (id, caseId, type, detail, actor, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(uid('E'), caseId, type, detail, actor, now());
}

export function getEvents(caseId: string): EventRow[] {
  return db().prepare(
    'SELECT * FROM events WHERE caseId = ? ORDER BY createdAt ASC',
  ).all(caseId) as EventRow[];
}

/** กัน LINE webhook ส่งซ้ำ: คืน true เฉพาะ event/message id ที่เพิ่งเห็นครั้งแรก */
export function markLineEventOnce(id: string): boolean {
  const key = String(id || '').trim();
  if (!key) return true;
  const t = now();
  db().prepare("DELETE FROM line_events WHERE createdAt < datetime('now', '-7 days')").run();
  const r = db().prepare('INSERT OR IGNORE INTO line_events (id, createdAt) VALUES (?, ?)').run(key, t);
  return r.changes > 0;
}
