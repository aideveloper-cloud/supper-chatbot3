// ───────── แม่แบบ + ตัวเรนเดอร์ข้อความใบเสนอราคา (pure — ใช้ได้ทั้ง server และ client) ─────────

export interface QuoteItem { name: string; qty: number; unit?: string; price: number; lineTotal?: number }

export interface QuoteTemplate {
  header: string;       // ส่วนหัว (ทักทาย + เกริ่น)
  itemFormat: string;   // รูปแบบบรรทัดรายการ — ใช้ {name} {qty} {unit} {price} {lineTotal}
  totalFormat: string;  // บรรทัดยอดรวม — ใช้ {total}
  footer: string;       // ส่วนท้าย
}

export const DEFAULT_QUOTE_TEMPLATE: QuoteTemplate = {
  header: 'เรียนคุณลูกค้าครับ\nผมสรุปราคาเบื้องต้นตามสเปกที่แจ้งไว้ให้ดังนี้ครับ',
  itemFormat: '• {name} จำนวน {qty} {unit} × {price} บาท = {lineTotal} บาท',
  totalFormat: '💰 ยอดรวมเบื้องต้น {total} บาท',
  footer: 'หากต้องการปรับจำนวน/สเปก หรือให้ทีมงานยืนยันรายละเอียดก่อนสั่งซื้อ แจ้งผมได้เลยครับ',
};

const baht = (n: number) => (Number(n) || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const fill = (tpl: string, map: Record<string, string>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => (k in map ? map[k] : `{${k}}`));

/** สร้างข้อความใบเสนอราคาจากแม่แบบ + รายการ + ยอดรวม */
export function renderQuote(t: QuoteTemplate, items: QuoteItem[], total: number): string {
  const lines = items
    .filter((it) => it.name)
    .map((it) => fill(t.itemFormat, {
      name: it.name,
      qty: baht(it.qty),
      unit: it.unit || '',
      price: baht(it.price),
      lineTotal: baht(it.lineTotal ?? (Number(it.qty) || 0) * (Number(it.price) || 0)),
    }).replace(/\s+/g, ' ').trim());
  const totalLine = fill(t.totalFormat, { total: baht(total) });
  return [t.header.trim(), ...lines, totalLine, t.footer.trim()].filter(Boolean).join('\n');
}
