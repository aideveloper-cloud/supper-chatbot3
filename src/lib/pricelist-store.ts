import fs from 'fs';
import path from 'path';

// ───────── คลังราคาแผง/รายการราคา (pricelists/*.md) + index + lookup ─────────
const DIR = path.join(process.cwd(), 'pricelists');
function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }

export interface PanelRow {
  model: string; surface: string; surfaceClass: string;
  height: number; width: number; wire: string; mesh: string; price: number;
}

export function listPriceLists(): string[] {
  ensure();
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.md'));
}
export function getPriceList(name: string): string {
  ensure();
  try { return fs.readFileSync(path.join(DIR, path.basename(name)), 'utf8'); } catch { return ''; }
}
export function savePriceList(name: string, content: string): string {
  ensure();
  let s = path.basename(name).replace(/[^a-zA-Z0-9ก-๙._-]/g, '_');
  if (!s.endsWith('.md')) s += '.md';
  fs.writeFileSync(path.join(DIR, s), content, 'utf8');
  return s;
}
export function deletePriceList(name: string) {
  const f = path.join(DIR, path.basename(name));
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

/** parse บรรทัด `model=... | surface=... | price=...` → object */
export function parsePanelRows(content: string): PanelRow[] {
  const rows: PanelRow[] = [];
  for (const line of content.split('\n')) {
    if (!/model=/.test(line) || !/\bprice=/.test(line)) continue;
    const o: Record<string, string> = {};
    for (const part of line.split('|')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      o[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    const price = parseFloat(o.price);
    if (!o.model || o.model === '...' || !isFinite(price) || price <= 0) continue;
    rows.push({
      model: o.model, surface: o.surface || '', surfaceClass: o.surface_class || o.surface || '',
      height: parseFloat(o.height) || 0, width: parseFloat(o.width) || 0,
      wire: o.wire || '', mesh: o.mesh || '', price,
    });
  }
  return rows;
}

/** รวมทุกไฟล์ราคาแผง */
export function allPanelRows(): PanelRow[] {
  let rows: PanelRow[] = [];
  for (const f of listPriceLists()) rows = rows.concat(parsePanelRows(getPriceList(f)));
  return rows;
}

export interface PanelGroup {
  surfaceClass: string; model: string; count: number;
  heights: number[]; widths: number[]; wires: string[]; meshes: string[];
  priceMin: number; priceMax: number;
}
export function buildIndex(rows: PanelRow[]): PanelGroup[] {
  const map = new Map<string, PanelGroup & { _h: Set<number>; _w: Set<number>; _wi: Set<string>; _m: Set<string> }>();
  for (const r of rows) {
    const key = r.surfaceClass + ' | ' + r.model;
    let g = map.get(key);
    if (!g) {
      g = { surfaceClass: r.surfaceClass, model: r.model, count: 0, heights: [], widths: [], wires: [], meshes: [], priceMin: Infinity, priceMax: 0, _h: new Set(), _w: new Set(), _wi: new Set(), _m: new Set() };
      map.set(key, g);
    }
    g.count++; g._h.add(r.height); g._w.add(r.width); if (r.wire) g._wi.add(r.wire); if (r.mesh) g._m.add(r.mesh);
    g.priceMin = Math.min(g.priceMin, r.price); g.priceMax = Math.max(g.priceMax, r.price);
  }
  return [...map.values()].map((g) => ({
    surfaceClass: g.surfaceClass, model: g.model, count: g.count,
    heights: [...g._h].sort((a, b) => a - b), widths: [...g._w].sort((a, b) => a - b),
    wires: [...g._wi], meshes: [...g._m], priceMin: g.priceMin, priceMax: g.priceMax,
  }));
}

/** สร้าง index แบบ markdown ให้ AI ใช้นำทาง (แทนการอ่านทั้งไฟล์) */
export function renderIndexMd(rows: PanelRow[]): string {
  const idx = buildIndex(rows).sort((a, b) => a.surfaceClass.localeCompare(b.surfaceClass) || a.model.localeCompare(b.model));
  let md = `# Panel Price Index (${rows.length} รุ่น)\nเลือกสเปกที่มีจริงด้านล่าง แล้ว lookup ราคาด้วย model + surface + height + width + wire + mesh\n`;
  let last = '';
  for (const g of idx) {
    if (g.surfaceClass !== last) { md += `\n## ${g.surfaceClass}\n`; last = g.surfaceClass; }
    md += `\n### ${g.model} (${g.count})\n- สูง(m): ${g.heights.join(', ')}\n- กว้าง(m): ${g.widths.join(', ')}\n- ลวด(mm): ${g.wires.join(', ') || '-'}\n- ตา: ${g.meshes.join(', ') || '-'}\n- ราคา: ${g.priceMin}–${g.priceMax} บาท/แผง\n`;
  }
  return md;
}

// ───────── ค่าเสา (post) + ค่าอุปกรณ์ (accessory) จากตาราง markdown ─────────
export interface PostRow { section: string; model: string; height: number; surface: string; type: string; size: string; thickness: string; price: number }
export interface AccessoryRow { name: string; surface: string; price: number }

const numv = (s: string) => parseFloat((s || '').replace(/[^\d.]/g, ''));

// ───────── ราคารั้วตาข่าย HJ / SS / TD จากตาราง markdown ─────────
export interface NetRow {
  product: string;
  heightCm: number;
  widthM: number;
  holeSize: string;
  wireMm: string;
  listPrice: number; // ราคาหน้าร้าน / รับเอง
  codPrice: number;  // ราคารวมจัดส่งเก็บเงินปลายทาง
}

function parseNetRows(content: string): NetRow[] {
  const rows: NetRow[] = [];
  let headers: string[] = [];
  for (const line of content.split('\n')) {
    const l = line.trim();
    if (!l.startsWith('|')) continue;
    const cells = l.split('|').slice(1, -1).map((c) => c.replace(/\\/g, '').trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    const joined = cells.join(' ');
    if (/Product/i.test(joined) && /(สูง|Height)/i.test(joined) && /Width/i.test(joined) && /COD/i.test(joined)) {
      headers = cells;
      continue;
    }
    if (!headers.length) continue;

    const o: Record<string, string> = {};
    headers.forEach((h, i) => { o[h] = cells[i] || ''; });
    const pick = (...patterns: RegExp[]) => {
      const key = Object.keys(o).find((k) => patterns.some((p) => p.test(k)));
      return key ? o[key] : '';
    };
    const product = pick(/^Product$/i);
    const heightCm = numv(pick(/สูง|Height/i));
    const widthM = numv(pick(/Width|ความยาว/i));
    const holeSize = pick(/Hole|ช่อง/i);
    const wireMm = pick(/ลวด|Wire/i);
    const listPrice = numv(pick(/ราคาหน้าร้าน/i, /^Price List$/i));
    const codPrice = numv(pick(/\bCOD\b/i));
    if (!product || !heightCm || !widthM || !listPrice || !codPrice) continue;
    rows.push({ product, heightCm, widthM, holeSize, wireMm, listPrice, codPrice });
  }
  return rows;
}

export function allNetRows(): NetRow[] {
  let rows: NetRow[] = [];
  for (const f of listPriceLists()) rows = rows.concat(parseNetRows(getPriceList(f)));
  return rows;
}

export interface NetSpec { heightCm?: number; widthM?: number; holeSize?: string }
export interface NetMatch { row: NetRow; exact: boolean; candidates: number }
export function lookupNetRoll(rows: NetRow[], spec: NetSpec): NetMatch | null {
  const norm = (s: unknown) => (s ?? '').toString().toLowerCase().replace(/\s+/g, '').replace(/×/g, 'x').trim();
  let cand = rows.slice();
  if (spec.holeSize) {
    const h = norm(spec.holeSize);
    cand = cand.filter((r) => norm(r.holeSize) === h || norm(r.holeSize).includes(h) || h.includes(norm(r.holeSize)));
  }
  if (spec.widthM) {
    const exactWidth = cand.filter((r) => r.widthM === spec.widthM);
    cand = exactWidth.length ? exactWidth : cand;
  }
  if (spec.heightCm) {
    const exactHeight = cand.filter((r) => r.heightCm === spec.heightCm);
    // ราคา/รุ่นตาข่ายผูกกับความสูงโดยตรง ถ้าไม่เจอความสูงตรง ไม่ควรเดารุ่นให้ลูกค้า
    if (!exactHeight.length) return null;
    cand = exactHeight;
  }
  if (!cand.length) return null;
  const h = spec.heightCm || 0, w = spec.widthM || 0;
  cand.sort((a, b) => (Math.abs(a.heightCm - h) - Math.abs(b.heightCm - h)) || (Math.abs(a.widthM - w) - Math.abs(b.widthM - w)));
  const best = cand[0];
  const exact = (!spec.heightCm || best.heightCm === spec.heightCm) && (!spec.widthM || best.widthM === spec.widthM)
    && (!spec.holeSize || norm(best.holeSize) === norm(spec.holeSize));
  return { row: best, exact, candidates: cand.length };
}

function parseTables(content: string): { posts: PostRow[]; accessories: AccessoryRow[] } {
  const posts: PostRow[] = []; const accessories: AccessoryRow[] = [];
  let section = ''; let headers: string[] = [];
  for (const line of content.split('\n')) {
    if (/^#{1,6}\s/.test(line)) { section = line.replace(/^#{1,6}\s+/, '').replace(/\\/g, '').replace(/^\d+\.\s*/, '').trim(); headers = []; continue; }
    const l = line.trim();
    if (!l.startsWith('|')) continue;
    const cells = l.split('|').slice(1, -1).map((c) => c.replace(/\\/g, '').trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // เส้นคั่น
    if (!headers.length) { headers = cells; continue; }       // แถวหัวตาราง
    const o: Record<string, string> = {};
    headers.forEach((h, i) => { o[h] = cells[i] || ''; });
    const price = numv(o['Price (THB)']);
    if (!isFinite(price) || price <= 0) continue;
    if (o['Product Name'] !== undefined && o['Model'] === undefined) {
      accessories.push({ name: o['Product Name'], surface: o['Surface'] || '', price });
    } else if (o['Model'] !== undefined) {
      posts.push({
        section, model: o['Model'], height: numv(o['Height (m)']) || 0, surface: o['Surface'] || '',
        type: o['Type of Post'] || '', size: o['Post Size (Inch)'] || '', thickness: o['Thickness (mm)'] || '', price,
      });
    }
  }
  return { posts, accessories };
}

export function allPostRows(): PostRow[] {
  let rows: PostRow[] = [];
  for (const f of listPriceLists()) rows = rows.concat(parseTables(getPriceList(f)).posts);
  return rows;
}
export function allAccessories(): AccessoryRow[] {
  let rows: AccessoryRow[] = [];
  for (const f of listPriceLists()) rows = rows.concat(parseTables(getPriceList(f)).accessories);
  return rows;
}

export interface PostGroup { section: string; surface: string; type: string; size: string; count: number; heights: number[]; thicknesses: string[]; priceMin: number; priceMax: number }
export function buildPostIndex(rows: PostRow[]): PostGroup[] {
  const map = new Map<string, PostGroup & { _h: Set<number>; _t: Set<string> }>();
  for (const r of rows) {
    const key = [r.surface, r.type, r.size].join(' | ');
    let g = map.get(key);
    if (!g) { g = { section: r.section, surface: r.surface, type: r.type, size: r.size, count: 0, heights: [], thicknesses: [], priceMin: Infinity, priceMax: 0, _h: new Set(), _t: new Set() }; map.set(key, g); }
    g.count++; g._h.add(r.height); if (r.thickness) g._t.add(r.thickness); g.priceMin = Math.min(g.priceMin, r.price); g.priceMax = Math.max(g.priceMax, r.price);
  }
  return [...map.values()].map((g) => ({ section: g.section, surface: g.surface, type: g.type, size: g.size, count: g.count, heights: [...g._h].sort((a, b) => a - b), thicknesses: [...g._t], priceMin: g.priceMin, priceMax: g.priceMax }));
}
export function renderPostIndexMd(rows: PostRow[]): string {
  const idx = buildPostIndex(rows);
  let md = `# Post Price Index (${rows.length} แบบ)\nเลือก surface + ชนิดเสา + ขนาด + ความหนา แล้ว lookup ตามความสูง\n`;
  for (const g of idx) md += `\n## ${g.surface} · ${g.type} · ${g.size}\n- สูง(m): ${g.heights.join(', ')}\n- หนา(mm): ${g.thicknesses.join(', ') || '-'}\n- ราคา: ${g.priceMin}–${g.priceMax} บาท/ต้น\n`;
  return md;
}

export interface PostSpec { surface?: string; type?: string; size?: string; thickness?: string; height?: number }
export interface PostMatch { row: PostRow; price: number; exact: boolean; candidates: number }
export function lookupPost(rows: PostRow[], spec: PostSpec): PostMatch | null {
  const norm = (s: unknown) => (s ?? '').toString().toLowerCase().trim();
  let cand = rows.slice();
  if (spec.surface) { const s = norm(spec.surface); cand = cand.filter((r) => norm(r.surface).includes(s) || (/galv|กัลวา|ซิงค์|ชุบ/.test(s) && /galv/i.test(r.surface))); }
  if (spec.type) cand = cand.filter((r) => norm(r.type).includes(norm(spec.type)) || norm(spec.type).includes(norm(r.type)));
  if (spec.size) cand = cand.filter((r) => norm(r.size) === norm(spec.size));
  if (spec.thickness) cand = cand.filter((r) => norm(r.thickness) === norm(spec.thickness) || norm(r.thickness).includes(norm(spec.thickness)));
  if (!cand.length) return null;
  const h = spec.height || 0;
  cand.sort((a, b) => Math.abs(a.height - h) - Math.abs(b.height - h));
  const best = cand[0];
  return { row: best, price: best.price, exact: !spec.height || best.height === h, candidates: cand.length };
}

// ───────── ราคาประตู (door) จากตาราง markdown ─────────
export interface DoorRow { section: string; height: number; width: number; productTotal: number; doorOnly?: number; withInstall: number; labor?: number }

function parseDoorTables(content: string): DoorRow[] {
  const rows: DoorRow[] = [];
  let section = ''; let cols: Record<string, number> = {}; let active = false;
  for (const line of content.split('\n')) {
    if (/^#{1,6}\s/.test(line)) {
      const t = line.replace(/^#{1,6}\s+/, '').replace(/\\/g, '').replace(/^\d+\.\s*/, '').trim();
      active = /Door/i.test(t); section = t; cols = {}; continue;
    }
    const l = line.trim();
    if (!active || !l.startsWith('|')) continue;
    const cells = l.split('|').slice(1, -1).map((c) => c.replace(/\\/g, '').trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    const joined = cells.join(' ');
    if (/Height/i.test(joined) && /Width/i.test(joined)) {  // แถวหัวตาราง
      cols = {};
      cells.forEach((c, i) => {
        if (/Height/i.test(c)) cols.height = i;
        else if (/Width/i.test(c)) cols.width = i;
        else if (/Door Only/i.test(c)) cols.doorOnly = i;
        else if (/Product Total|Product Only/i.test(c)) cols.total = i;
        else if (/With Installation/i.test(c)) cols.install = i;
        else if (/Labor/i.test(c)) cols.labor = i;
      });
      continue;
    }
    if (cols.height === undefined || cols.width === undefined) continue;
    const num = (i?: number) => (i === undefined ? undefined : parseFloat((cells[i] || '').replace(/[^\d.]/g, '')));
    const height = num(cols.height), width = num(cols.width), total = num(cols.total);
    if (!isFinite(height!) || !isFinite(width!) || !isFinite(total!)) continue;
    rows.push({ section, height: height!, width: width!, productTotal: total!, doorOnly: num(cols.doorOnly), withInstall: num(cols.install) ?? total!, labor: num(cols.labor) });
  }
  return rows;
}
export function allDoorRows(): DoorRow[] {
  let rows: DoorRow[] = [];
  for (const f of listPriceLists()) rows = rows.concat(parseDoorTables(getPriceList(f)));
  return rows;
}
export interface DoorGroup { section: string; count: number; heights: number[]; widths: number[]; totalMin: number; totalMax: number }
export function buildDoorIndex(rows: DoorRow[]): DoorGroup[] {
  const map = new Map<string, DoorGroup & { _h: Set<number>; _w: Set<number> }>();
  for (const r of rows) {
    let g = map.get(r.section);
    if (!g) { g = { section: r.section, count: 0, heights: [], widths: [], totalMin: Infinity, totalMax: 0, _h: new Set(), _w: new Set() }; map.set(r.section, g); }
    g.count++; g._h.add(r.height); g._w.add(r.width); g.totalMin = Math.min(g.totalMin, r.productTotal); g.totalMax = Math.max(g.totalMax, r.productTotal);
  }
  return [...map.values()].map((g) => ({ section: g.section, count: g.count, heights: [...g._h].sort((a, b) => a - b), widths: [...g._w].sort((a, b) => a - b), totalMin: g.totalMin, totalMax: g.totalMax }));
}
export function renderDoorIndexMd(rows: DoorRow[]): string {
  const idx = buildDoorIndex(rows);
  let md = `# Door Price Index (${rows.length} แบบ)\nเลือกประเภทประตู + ความสูง + ความกว้าง แล้ว lookup ราคา (เฉพาะสินค้า / รวมติดตั้ง)\n`;
  for (const g of idx) md += `\n## ${g.section}\n- สูง(m): ${g.heights.join(', ')}\n- กว้าง(m): ${g.widths.join(', ')}\n- ราคาเฉพาะสินค้า: ${g.totalMin.toLocaleString()}–${g.totalMax.toLocaleString()} บาท\n`;
  return md;
}
export interface DoorSpec { type?: string; height?: number; width?: number }
export interface DoorMatch { row: DoorRow; exact: boolean; candidates: number }
export function lookupDoor(rows: DoorRow[], spec: DoorSpec): DoorMatch | null {
  const norm = (s: unknown) => (s ?? '').toString().toLowerCase();
  let cand = rows.slice();
  if (spec.type) {
    const t = norm(spec.type);
    cand = cand.filter((r) => {
      const s = norm(r.section); let ok = true;
      if (/swing|เปิด/.test(t)) ok = ok && /swing/.test(s);
      if (/slid|เลื่อน/.test(t)) ok = ok && /sliding/.test(s);
      if (/modern/.test(t)) ok = ok && /modern/.test(s);
      if (/standard|มาตรฐาน/.test(t)) ok = ok && /standard/.test(s);
      return ok;
    });
  }
  if (!cand.length) return null;
  const h = spec.height || 0, w = spec.width || 0;
  cand.sort((a, b) => (Math.abs(a.height - h) - Math.abs(b.height - h)) || (Math.abs(a.width - w) - Math.abs(b.width - w)));
  const best = cand[0];
  return { row: best, exact: (!spec.height || best.height === h) && (!spec.width || best.width === w), candidates: cand.length };
}

export interface PanelSpec { model?: string; surface?: string; height?: number; width?: number; wire?: string; mesh?: string }
export interface PanelMatch { row: PanelRow; price: number; exact: boolean; candidates: number }

/** ค้นราคาแผงตามสเปก (เลือกที่ตรง/ใกล้ height-width สุด) */
export function lookupPanel(rows: PanelRow[], spec: PanelSpec): PanelMatch | null {
  const norm = (s: unknown) => (s ?? '').toString().toLowerCase().trim();
  let cand = rows.slice();
  if (spec.model) cand = cand.filter((r) => norm(r.model).includes(norm(spec.model)) || norm(spec.model).includes(norm(r.model)));
  if (spec.surface) {
    const s = norm(spec.surface);
    cand = cand.filter((r) => norm(r.surface).includes(s) || norm(r.surfaceClass).includes(s) || (/galv|กัลวา|ซิงค์|ชุบ/.test(s) && r.surfaceClass === 'Galvanized'));
  }
  if (spec.wire) cand = cand.filter((r) => norm(r.wire) === norm(spec.wire) || norm(r.wire).includes(norm(spec.wire)));
  if (spec.mesh) cand = cand.filter((r) => norm(r.mesh) === norm(spec.mesh) || norm(r.mesh).includes(norm(spec.mesh)));
  if (!cand.length) return null;
  const h = spec.height || 0, w = spec.width || 0;
  cand.sort((a, b) => (Math.abs(a.height - h) - Math.abs(b.height - h)) || (Math.abs(a.width - w) - Math.abs(b.width - w)));
  const best = cand[0];
  const exact = (!spec.height || best.height === h) && (!spec.width || best.width === w);
  return { row: best, price: best.price, exact, candidates: cand.length };
}
