import { rule } from './rules';

// ───────── อ่านตารางตัดสินใจวิธีรับสินค้าจาก rules/delivery-decision.md ─────────
export interface DeliveryRule { match: string; pct: number; flat: number; note: string }

export function deliveryRules(): DeliveryRule[] {
  const md = rule('delivery-decision');
  const rows: DeliveryRule[] = [];
  for (const line of md.split('\n')) {
    const l = line.trim();
    if (!l.startsWith('|')) continue;
    if (/ตัวเลือก|^\|\s*-/.test(l) || /---/.test(l)) continue; // ข้ามหัวตาราง/เส้นคั่น
    const cells = l.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length < 3 || !cells[0]) continue;
    rows.push({ match: cells[0], pct: parseFloat(cells[1]) || 0, flat: parseFloat(cells[2]) || 0, note: cells[3] || '' });
  }
  return rows;
}

/** หาแถวตัดสินใจที่ตรงกับคำตอบของลูกค้า */
export function resolveDelivery(method: string): { label: string; pct: number; flat: number } {
  const m = (method || '').trim();
  const rules = deliveryRules();
  let r = rules.find((x) => (m && (m.includes(x.match) || x.match.includes(m))));
  if (!r && /ปลายทาง|เก็บเงิน/.test(m) && !/รับเอง/.test(m)) {
    r = rules.find((x) => /ปลายทาง|เก็บเงิน/.test(x.match));
  }
  return r ? { label: r.match, pct: r.pct, flat: r.flat } : { label: m || 'มารับเอง', pct: 0, flat: 0 };
}
