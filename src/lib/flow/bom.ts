import { catalog, findProduct } from './approved';
import { resolveDelivery } from '../delivery';
import { bomOverrides } from '../bom-store';
import { allDoorRows, lookupDoor, allNetRows, lookupNetRoll, allPanelRows, lookupPanel, allPostRows, lookupPost } from '../pricelist-store';
import { getPriceRule } from '../price-rules-store';
import type { NetRollBomLine, PriceResult, PricedLine } from '../types';

// ───────── คำนวณจำนวน BOM รั้วตะแกรงเหล็ก (ตาม bom/logic-steelmesh.md) ─────────
const DIVISOR: Record<number, number> = { 2.0: 2.06, 2.4: 2.46, 3.0: 3.08 };
export function fenceBom(lengthM: number, panelLenM = 2.4, surface = 'concrete', overlapM?: number) {
  // K Garden quote rule: นับจำนวนแผงจากช่วงเต็มของความยาวแผงมาตรฐาน
  // เช่น 10 ม. / 2.4 ม. = 4.16 → ใช้ 4 แผง, เสา = แผง + 1
  // คง divisor ไว้เพื่อ debug/compat แต่จำนวนแผงใช้ panelLenM ตามสูตรขายจริง
  const divisor = overlapM == null ? (DIVISOR[panelLenM] ?? (panelLenM + (panelLenM >= 3 ? 0.08 : 0.06))) : panelLenM + overlapM;
  const panels = Math.max(1, Math.floor(lengthM / panelLenM));
  const posts = panels + 1;
  const anchors = surface === 'concrete' ? posts * 4 : 0;
  return { divisor, panels, posts, anchors };
}

// ───────── คำนวณจำนวนม้วนรั้วตาข่าย (ตาม bom/logic-net.md) ─────────
// ใช้ม้วน 50ม. ก่อน (ปัดลง) แล้วเศษที่เหลือใช้ม้วน 30ม. (ปัดขึ้น) — ทุกม้วนเต็มม้วน
const ROLL_LARGE = 50, ROLL_SMALL = 30;
export function rollBom(totalLengthM: number) {
  const len = Math.max(0, Number(totalLengthM) || 0);
  const roll50 = Math.floor(len / ROLL_LARGE);
  const remaining = len - roll50 * ROLL_LARGE;
  const roll30 = remaining > 0 ? Math.ceil(remaining / ROLL_SMALL) : 0;
  return { roll50, roll30, totalRolls: roll50 + roll30 };
}

/** คิดราคารั้วตาข่ายจาก HJ price list: ราคาเป็น "ต่อม้วน" ตามรุ่น/สูง/ความยาว/ช่อง */
export function priceNetRoll(answers: Record<string, string>): PriceResult {
  if (/ลวดตาข่าย/.test(answers.type || '')) throw new Error('ลวดตาข่ายต้องให้ทีมงานยืนยันรุ่นและราคา');
  const num = (s?: string) => parseFloat((s || '').replace(/[^\d.]/g, '')) || 0;
  const heightM = num(answers.height);
  const heightCm = heightM > 0 && heightM <= 10 ? Math.round(heightM * 100) : Math.round(heightM);
  const qtyText = answers.quantity || '';
  const requestedQty = num(qtyText);
  if (!heightCm) throw new Error('ไม่ทราบความสูงรั้วตาข่าย');
  if (!answers.mesh) throw new Error('ไม่ทราบขนาดช่องตาข่าย');
  if (!requestedQty) throw new Error('ไม่ทราบจำนวนม้วน');

  const cod = /ปลายทาง|cod|ส่ง|จัดส่ง/.test(answers.delivery || '');
  const rows = allNetRows();
  const netLines: NetRollBomLine[] = [];

  const addRollLine = (widthM: number, rolls: number) => {
    if (rolls <= 0) return;
    const match = lookupNetRoll(rows, { heightCm, widthM, holeSize: answers.mesh });
    if (!match) throw new Error(`ไม่พบราคาตาข่ายตามสเปก สูง ${heightCm} ซม. · ${widthM} ม. · ${answers.mesh}`);
    const row = match.row;
    netLines.push({
      product: row.product,
      heightCm: row.heightCm,
      widthM: row.widthM,
      holeSize: row.holeSize,
      wireMm: row.wireMm,
      qty: rolls,
      listPrice: row.listPrice,
      codPrice: row.codPrice,
      listTotal: row.listPrice * rolls,
      codTotal: row.codPrice * rolls,
    });
  };

  const quantityIsMeters = /เมตร|ม\./.test(qtyText) && !/ม้วน/.test(qtyText);
  let requestedLengthM: number | undefined;
  let roll50 = 0;
  let roll30 = 0;
  let totalRolls = 0;

  if (quantityIsMeters) {
    requestedLengthM = requestedQty;
    const bom = rollBom(requestedLengthM);
    roll50 = bom.roll50;
    roll30 = bom.roll30;
    totalRolls = bom.totalRolls;
    if (totalRolls <= 0) throw new Error('ความยาวพื้นที่ต้องมากกว่า 0 เมตร');
    addRollLine(50, roll50);
    addRollLine(30, roll30);
  } else {
    const widthM = num(answers.length);
    if (!widthM) throw new Error('ไม่ทราบความยาวต่อม้วน');
    const rolls = Math.ceil(requestedQty);
    if (rolls <= 0) throw new Error('จำนวนม้วนต้องมากกว่า 0');
    if (widthM === 50) roll50 = rolls;
    if (widthM === 30) roll30 = rolls;
    totalRolls = rolls;
    addRollLine(widthM, rolls);
  }

  const listTotal = netLines.reduce((s, l) => s + l.listTotal, 0);
  const codTotal = netLines.reduce((s, l) => s + l.codTotal, 0);
  const grandTotal = cod ? codTotal : listTotal;
  const codSurcharge = cod ? codTotal - listTotal : 0;
  const first = netLines[0];
  const productCode = netLines.map((l) => l.product).filter((v, i, a) => a.indexOf(v) === i).join(' + ');
  const productName = netLines.length === 1
    ? `รั้วตาข่าย ${first.product} สูง ${first.heightCm} ซม. ยาว ${first.widthM} ม. ช่อง ${first.holeSize} ลวด ${first.wireMm} มม.`
    : `รั้วตาข่าย สูง ${heightCm} ซม. ช่อง ${first.holeSize} ลวด ${first.wireMm} มม. ตามสูตรม้วน 50/30 ม.`;
  const lines: PricedLine[] = netLines.map((l) => ({
    item: `รั้วตาข่าย ${l.product} สูง ${l.heightCm} ซม. ยาว ${l.widthM} ม. ช่อง ${l.holeSize} ลวด ${l.wireMm} มม.`,
    qty: l.qty,
    unit: 'ม้วน',
    unitCost: l.listPrice,
    lineCost: l.listTotal,
  }));

  return {
    productCode,
    productName,
    orderQty: totalRolls,
    orderUnit: 'ม้วน',
    lines,
    materialCost: listTotal,
    laborCost: 0,
    totalCost: listTotal,
    marginPct: 0,
    beforeVat: listTotal,
    vatPct: 0,
    vat: 0,
    total: listTotal,
    deliveryMethod: cod ? 'เก็บเงินปลายทาง (รวมส่ง)' : 'มารับเองที่ร้าน',
    codSurcharge,
    grandTotal,
    netRollBom: {
      requestedLengthM,
      roll50,
      roll30,
      totalRolls,
      cod,
      lines: netLines,
    },
  };
}

function steelmeshConfig() {
  const c = getPriceRule('checker', 'steelmesh');
  const lines = c.split('\n').filter((l) => l.trim().startsWith('-'));
  const num = (...kw: string[]) => {
    for (const line of lines) {
      if (kw.some((k) => line.includes(k))) { const m = line.split(':').slice(1).join(':').match(/([\d.]+)/); if (m) return parseFloat(m[1]); }
    }
    return undefined;
  };
  const str = (...kw: string[]) => {
    for (const line of lines) {
      if (kw.some((k) => line.includes(k))) { const v = line.split(':').slice(1).join(':').trim(); if (v) return v; }
    }
    return undefined;
  };
  return {
    panelLen: num('ขนาดแผง') ?? 2.4,
    anchorPrice: num('ราคาพุก') ?? 8.5,
    laborPerM: num('ค่าติดตั้งต่อเมตร') ?? 150,
    shipping: num('ค่าขนส่ง') ?? 0,
    heightDelta: num('ส่วนต่างความสูงแผง') ?? 0.1,
    defaultModel: str('รุ่นเริ่มต้น') ?? 'V Shape',
    post4: str('เสาลวด 4 มิล') ?? '1 1/2',
    post5: str('เสาลวด 5 มิล') ?? '40x60 mm.',
    post6: str('เสาลวด 6 มิล') ?? '2',
  };
}

function isDarkGreyGreenSurface(surface: string): boolean {
  const s = surface.toLowerCase().replace(/gray/g, 'grey').replace(/\s+/g, '');
  return /darkgrey.*darkgreen|เทาเข้ม.*เขียวเข้ม|เขียวเข้ม.*เทาเข้ม/.test(s);
}

/** เสาที่จับคู่ตามขนาดลวด (ตามมาตรฐานบริษัท) — แก้ได้ใน checker-steelmesh.md */
function postSizeForWire(cfg: ReturnType<typeof steelmeshConfig>, wire: string, panelSurface = ''): string | undefined {
  if (wire === '4') return cfg.post4;
  if (wire === '5' && isDarkGreyGreenSurface(panelSurface)) return cfg.post5;
  if (wire === '6') return cfg.post6;
  return undefined;
}

/** คิดราคารั้วตะแกรงเหล็ก: BOM matching (แผง/ลวด/เสา) → จำนวนตามสูตร → ราคา */
export function priceSteelmesh(answers: Record<string, string>): PriceResult {
  const num = (s?: string) => parseFloat((s || '').replace(/[^\d.]/g, '')) || 0;
  const cfg = steelmeshConfig();
  const length = num(answers.quantity || answers.length);
  if (length <= 0) throw new Error('ไม่ทราบความยาวรั้ว');

  // ── ติดตั้ง / พื้นผิว: quote มาตรฐานใส่พุกให้ก่อน ยกเว้นระบุพื้นดิน/ไม่ใช้พุก · ค่าแรงคิดเฉพาะเมื่อขอติดตั้ง ──
  const install = /ติดตั้ง/.test(answers.install || '') && !/อย่างเดียว|เฉพาะสินค้า|ไม่/.test(answers.install || '');
  const surfaceText = `${answers.install_surface || ''} ${answers.site || ''} ${answers.install || ''}`;
  const concrete = !/ดิน|soil|ไม่เอาพุก|ไม่ใช้พุก/.test(surfaceText);

  // ── BOM Matching: แปลงคำพูดลูกค้า → สเปกแผง/เสา ──
  const fenceHeight = num(answers.height);
  const panelHeight = fenceHeight > 0 ? Math.max(0.1, round2(fenceHeight - cfg.heightDelta)) : 0;
  const panelLen = num(answers.panel_length) || cfg.panelLen;
  const wire = (answers.wire || '').replace(/[^\d.]/g, '');
  const model = answers.model || cfg.defaultModel;
  const matSurface = answers.surface || 'Galvanized';

  const bom = fenceBom(length, panelLen, concrete ? 'concrete' : 'soil');

  const pm = lookupPanel(allPanelRows(), { model, surface: matSurface, height: panelHeight, width: panelLen, wire, mesh: answers.mesh });
  if (!pm) throw new Error('ไม่พบราคาแผงตามสเปก');
  const postSize = answers.post_size || postSizeForWire(cfg, wire, pm.row.surface);
  const postSurface = isDarkGreyGreenSurface(pm.row.surface) ? 'Color DarkGray/DarkGreen' : matSurface;
  const postM = lookupPost(allPostRows(), { surface: postSurface, type: answers.post_type, size: postSize, thickness: answers.post_thickness, height: num(answers.post_height) || fenceHeight });
  const panelPrice = pm.price, postPrice = postM ? postM.price : 0;

  const panelCost = round2(bom.panels * panelPrice);
  const postCost = round2(bom.posts * postPrice);
  const anchorCost = round2(bom.anchors * cfg.anchorPrice);
  const laborCost = install ? round2(cfg.laborPerM * length) : 0;
  const shipping = cfg.shipping;

  const postLabel = postM ? `${postM.row.type} ${postM.row.size} นิ้ว`.trim() : 'ตามรุ่นมาตรฐาน';
  const modelThai = /v\s*shape/i.test(pm.row.model) ? 'วีเชฟ' : pm.row.model;
  const lines: PricedLine[] = [
    { item: `แผงรั้ว${modelThai} ขนาด ${pm.row.height}*${pm.row.width} เมตร ลวด ${pm.row.wire || wire || '-'} มิล`, qty: bom.panels, unit: 'แผง', unitCost: panelPrice, lineCost: panelCost },
    { item: `เสารั้ว ขนาด ${postM ? postM.row.height : fenceHeight} เมตร`, qty: bom.posts, unit: 'ต้น', unitCost: postPrice, lineCost: postCost },
  ];
  if (bom.anchors > 0) lines.push({ item: 'พุก 3 หุน', qty: bom.anchors, unit: 'ตัว', unitCost: cfg.anchorPrice, lineCost: anchorCost });
  if (install) lines.push({ item: `ค่าติดตั้ง ${length} ม.`, qty: length, unit: 'เมตร', unitCost: cfg.laborPerM, lineCost: laborCost });
  if (shipping > 0) lines.push({ item: 'ค่าขนส่ง', qty: 1, unit: 'เหมา', unitCost: shipping, lineCost: shipping });

  const materialCost = round2(panelCost + postCost + anchorCost + shipping);
  const subtotal = round2(materialCost + laborCost); // ราคารวม (ยังไม่คิด VAT)
  const match = {
    panel: `${pm.row.height} x ${pm.row.width} เมตร`,
    wireSize: `${pm.row.wire || wire || '-'} มิล`,
    post: postLabel,
    panelQty: bom.panels,
    postQty: bom.posts,
  };
  return {
    productCode: 'STEELMESH', productName: `รั้วตะแกรงเหล็ก ${model} ลวด ${pm.row.wire || wire || '-'} มิล สูง ${fenceHeight || pm.row.height} ม. ยาว ${length} ม. · ${bom.panels} แผง/${bom.posts} เสา`,
    orderQty: length, orderUnit: 'เมตร', lines, materialCost, laborCost, totalCost: subtotal, marginPct: 0,
    beforeVat: subtotal, vatPct: 0, vat: 0, total: subtotal, deliveryMethod: install ? 'รวมติดตั้ง' : 'เฉพาะสินค้า', codSurcharge: 0, grandTotal: subtotal,
    match,
  };
}

/** ลูกค้าไม่ระบุขนาดลวด → เสนอรุ่นมาตรฐานก่อน: V Shape ลวด 6 มิล
 *  รุ่น 4 มิลเป็นตัวเลือกราคาประหยัด จะเสนอเมื่อผู้ใช้ถามว่า "มีถูกกว่านี้ไหม"
 */
export function priceSteelmeshOptions(answers: Record<string, string>): PriceResult {
  const wire = (answers.wire || '').replace(/[^\d.]/g, '');
  if (wire) return priceSteelmesh(answers); // ระบุลวดแล้ว → ใบเดียวตามปกติ
  return priceSteelmesh({ ...answers, model: answers.model || 'V Shape', wire: '6 มิล' });
}

/** คิดราคาประตูจากตาราง pricelists/doors.md (เลือกราคา รวมติดตั้ง/เฉพาะสินค้า ตามที่ลูกค้าเลือก) */
export function priceDoor(answers: Record<string, string>): PriceResult {
  const rows = allDoorRows();
  if (!rows.length) throw new Error('ยังไม่มีตารางราคาประตู (อัปโหลด doors.md)');
  const num = (s?: string) => parseFloat((s || '').replace(/[^\d.]/g, '')) || 0;
  const m = lookupDoor(rows, { type: answers.type, height: num(answers.height), width: num(answers.width) });
  if (!m) throw new Error('ไม่พบราคาประตูตามสเปกที่เลือก');
  const install = /ติดตั้ง/.test(answers.install || '') && !/อย่างเดียว|สินค้า|ไม่/.test(answers.install || '');
  const listPrice = install ? m.row.withInstall : m.row.productTotal; // ราคาในตาราง (ยังไม่คิด VAT)
  const label = `${m.row.section} · สูง ${m.row.height} × กว้าง ${m.row.width} ${install ? '(รวมติดตั้ง)' : '(เฉพาะสินค้า)'}`;
  return {
    productCode: 'DOOR', productName: m.row.section, orderQty: 1, orderUnit: 'ชุด',
    lines: [{ item: label, qty: 1, unit: 'ชุด', unitCost: listPrice, lineCost: listPrice }],
    materialCost: listPrice, laborCost: 0, totalCost: listPrice, marginPct: 0,
    beforeVat: listPrice, vatPct: 0, vat: 0, total: listPrice,
    deliveryMethod: install ? 'รวมติดตั้ง' : 'รับสินค้าเอง', codSurcharge: 0, grandTotal: listPrice,
  };
}

// ───────── แตก BOM + คิดราคา (โปรแกรมล้วน, deterministic) ─────────
// ตามกฎใน rules/bom-rules.md — AI ไม่คิดเลขเอง

const round2 = (n: number) => Math.round(n * 100) / 100;

/** เส้นทาง NO-BOM: ใช้ราคามาตรฐานต่อหน่วยจากฐานข้อมูล (Price Checker) */
export function priceStandard(code: string, orderQty: number): PriceResult {
  const p = findProduct(code);
  if (!p) throw new Error(`ไม่พบสินค้า ${code}`);
  if (!p.standardPrice) throw new Error(`สินค้า ${code} ไม่มีราคามาตรฐาน`);
  const qty = Number(orderQty) || 0;
  if (qty <= 0) throw new Error('จำนวนสั่งต้องมากกว่า 0');
  const beforeVat = round2(p.standardPrice * qty);
  const vatPct = catalog().vatPct;
  const vat = round2(beforeVat * (vatPct / 100));
  return {
    productCode: p.code,
    productName: p.name,
    orderQty: qty,
    orderUnit: p.unit,
    lines: [{ item: 'ราคามาตรฐาน', qty, unit: p.unit, unitCost: p.standardPrice, lineCost: beforeVat }],
    materialCost: beforeVat,
    laborCost: 0,
    totalCost: beforeVat,
    marginPct: 0,
    beforeVat,
    vatPct,
    vat,
    total: round2(beforeVat + vat),
  };
}

export function priceProduct(code: string, orderQty: number): PriceResult {
  const p = findProduct(code);
  if (!p) throw new Error(`ไม่พบสินค้า ${code}`);
  if (p.status !== 'approved') throw new Error(`สินค้า ${code} ไม่อยู่ในเกณฑ์คิดราคาอัตโนมัติ`);
  // BOM ที่อัปโหลดเป็น .md จะทับ BOM ใน catalog (ถ้ามี)
  const ov = bomOverrides()[code];
  const bomLines = ov?.bom?.length ? ov.bom : p.bom;
  const laborPerUnit = ov?.laborPerUnit ?? p.laborPerUnit;
  const marginPct = ov?.marginPct ?? p.marginPct;
  if (!bomLines || bomLines.length === 0) throw new Error(`สินค้า ${code} ไม่มีข้อมูล BOM`);
  const qty = Number(orderQty) || 0;
  if (qty <= 0) throw new Error('จำนวนสั่งต้องมากกว่า 0');

  const lines: PricedLine[] = bomLines.map((b) => {
    const lineQty = round2(b.qtyPerUnit * qty);
    return {
      item: b.item,
      qty: lineQty,
      unit: b.unit,
      unitCost: b.cost,
      lineCost: round2(lineQty * b.cost),
    };
  });

  const materialCost = round2(lines.reduce((s, l) => s + l.lineCost, 0));
  const laborCost = round2(laborPerUnit * qty);
  const totalCost = round2(materialCost + laborCost);
  const beforeVat = round2(totalCost * (1 + marginPct / 100));
  const vatPct = catalog().vatPct;
  const vat = round2(beforeVat * (vatPct / 100));
  const total = round2(beforeVat + vat);

  return {
    productCode: p.code,
    productName: p.name,
    orderQty: qty,
    orderUnit: p.unit,
    lines,
    materialCost,
    laborCost,
    totalCost,
    marginPct,
    beforeVat,
    vatPct,
    vat,
    total,
  };
}

/** ปรับราคาตามวิธีรับสินค้า — อ่านการตัดสินใจจาก rules/delivery-decision.md */
export function applyDelivery(price: PriceResult, method: string): PriceResult {
  const r = resolveDelivery(method);
  const surcharge = round2(price.total * r.pct / 100 + r.flat);
  return {
    ...price,
    deliveryMethod: r.label,
    codSurcharge: surcharge,
    grandTotal: round2(price.total + surcharge),
  };
}
