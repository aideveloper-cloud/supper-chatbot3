// ───────── ชนิดข้อมูลกลาง (shared types) ─────────

export type CaseStatus =
  | 'intake'            // AI-1 กำลังคุย/เก็บข้อมูล
  | 'scoring'           // ให้คะแนน lead
  | 'product_gate'      // เช็ครายการอนุมัติ
  | 'await_price_review'// รอคนประเมินราคา (สินค้าไม่อยู่/ก้ำกึ่ง)
  | 'pricing'           // Price Checker — แตก BOM/ราคามาตรฐาน + ค่าจัดส่ง
  | 'price_qc'          // Price QC Agent — AI-2 ตรวจราคา
  | 'drafting'          // Quotation Generator — AI-1 ร่างใบเสนอราคา
  | 'qc'                // (เดิม) ตรวจเอกสาร — ไม่ใช้ใน flow ใหม่
  | 'await_qc_fix'      // Price QC ไม่ผ่าน รอคนตัดสิน
  | 'await_approval'    // ยอดเกิน threshold รอคนอนุมัติ
  | 'sending'           // กำลังส่ง LINE
  | 'await_contact'     // เสนอราคาแล้ว รอลูกค้าให้ชื่อ-เบอร์ (ถามหลังราคา ไม่รีบ)
  | 'sent'              // ส่งแล้ว/ปิดการขายเบื้องต้น
  | 'await_loss_reason' // ลูกค้าแจ้งเลือกเจ้าอื่น รอคำตอบเหตุผล (Product/Price/Promotion/Place)
  | 'rejected';         // ปิดเคส/ปฏิเสธ

// ช่วงย่อยภายในสถานะ intake
export type IntakeStage = 'hook' | 'choice' | 'qualify';

export interface CaseRow {
  id: string;
  lineUserId: string;
  status: CaseStatus;
  intakeStage: IntakeStage;
  category: string; // key ของหมวดที่ลูกค้าเลือก
  // ข้อมูลที่เก็บได้
  productQuery: string;
  productCode: string | null;
  matchConfidence: number;
  quantity: number;
  unit: string;
  customerName: string;
  contact: string;
  province: string;
  notes: string;
  infoComplete: number; // 0/1
  answers: string | null;      // JSON คำตอบที่เก็บได้จาก QUALIFY flow
  pendingField: string | null; // ฟิลด์ของคำถามที่กำลังรอคำตอบอยู่
  // lead
  leadScore: number | null;
  leadTier: string | null;
  leadReason: string | null;
  // ราคา
  bomJson: string | null;
  total: number | null;
  needsApproval: number; // 0/1
  // ใบเสนอราคา
  quoteNo: string | null;
  quoteMd: string | null;
  lineMessage: string | null;
  // qc
  qcPass: number | null; // 0/1/null
  qcIssues: string | null;
  // ติดตามอัตโนมัติหลังเสนอราคา
  quoteSentAt: string | null;    // ISO เวลาที่ส่งใบเสนอราคาให้ลูกค้า
  followupSentAt: string | null; // ISO เวลาที่ส่งข้อความติดตาม 3 วัน (null = ยังไม่ส่ง) — ส่งครั้งเดียว
  createdAt: string;
  updatedAt: string;
}

export interface MessageRow {
  id: string;
  caseId: string;
  role: 'customer' | 'ai1' | 'ai2' | 'system' | 'admin';
  text: string;
  choices: string | null; // JSON ของปุ่มตัวเลือก (quick reply) ถ้ามี
  images: string | null;  // JSON ของ URL รูปที่ส่งไปด้วย ถ้ามี
  createdAt: string;
}

export interface EventRow {
  id: string;
  caseId: string;
  type: string;
  detail: string;
  actor: string; // 'ai1' | 'ai2' | 'program' | 'human:<name>' | 'customer'
  createdAt: string;
}

// ───────── สินค้า / BOM ─────────
export interface BomLine {
  item: string;
  qtyPerUnit: number;
  unit: string;
  cost: number;
}
export interface Product {
  code: string;
  name: string;
  aliases: string[];
  unit: string;
  status: 'approved' | 'review';
  reviewReason?: string;
  standardPrice?: number; // ราคามาตรฐานต่อหน่วย (ก่อน VAT) — ใช้เส้นทาง NO-BOM
  laborPerUnit: number;
  marginPct: number;
  bom: BomLine[];
}
// ขั้นตอนคำถามใน QUALIFY (แก้ผ่าน UI ได้)
export interface QualifyStep {
  id: string;
  field: string;        // ชื่อฟิลด์ที่เก็บคำตอบ (เช่น model, height, quantity, install, province, site, contact)
  question: string;     // ข้อความคำถาม (โทนผู้ชาย)
  options: string[];    // ปุ่มตัวเลือก (quick reply) — ว่าง = พิมพ์ตอบอิสระ
  required: boolean;
  showIf?: { field: string; equals: string }; // ถามเฉพาะเมื่อคำตอบก่อนหน้าตรงเงื่อนไข
}

export interface Category {
  key: string;
  label: string;
  keywords: string[];
  productCodes: string[];
  qualifyFlow?: QualifyStep[]; // ถ้าไม่กำหนด ใช้ flow เริ่มต้นตามชนิดหมวด
}
export interface Catalog {
  currency: string;
  vatPct: number;
  categories: Category[];
  qualify?: { requiredCommon: string[]; requiredForPriceable: string[]; note?: string };
  delivery?: { codFeePct?: number; codShippingFlat?: number };
  products: Product[];
}

// ผลคิดราคา
export interface PricedLine {
  item: string;
  qty: number;       // qtyPerUnit * orderQty
  unit: string;
  unitCost: number;
  lineCost: number;  // qty * cost
}
export interface PriceResult {
  productCode: string;
  productName: string;
  orderQty: number;
  orderUnit: string;
  lines: PricedLine[];
  materialCost: number;
  laborCost: number;
  totalCost: number;
  marginPct: number;
  beforeVat: number;
  vatPct: number;
  vat: number;
  total: number;             // ยอดสินค้า (รวม VAT) ก่อนค่าจัดส่ง
  deliveryMethod?: string;   // วิธีรับสินค้า
  codSurcharge?: number;     // ค่าบริการเก็บเงินปลายทาง/จัดส่ง
  grandTotal?: number;       // ยอดสุทธิรวมค่าจัดส่ง (= total + codSurcharge)
  match?: SteelmeshMatch;    // ผลจับคู่ BOM (รั้วตะแกรงเหล็ก) — แผง/ลวด/เสา/จำนวน
  comparison?: boolean;      // true = ใบเสนอราคาเปรียบเทียบหลายตัวเลือก (ดู options)
  options?: PriceOption[];   // ตัวเลือกเปรียบเทียบ (เช่น ลวด 4 มิล / 6 มิล)
  netRollBom?: NetRollBom;   // ผลแตกม้วนรั้วตาข่ายตาม bom/logic-net.md
}

/** ผลแตกม้วนรั้วตาข่ายตามใบ calculation: ใช้ม้วน 50 ม. ก่อน แล้วเศษใช้ม้วน 30 ม. */
export interface NetRollBom {
  requestedLengthM?: number;
  roll50: number;
  roll30: number;
  totalRolls: number;
  cod: boolean;
  lines: NetRollBomLine[];
}

export interface NetRollBomLine {
  product: string;
  heightCm: number;
  widthM: number;
  holeSize: string;
  wireMm: string;
  qty: number;
  listPrice: number;
  codPrice: number;
  listTotal: number;
  codTotal: number;
}

/** ผลของ BOM Matching Agent (รั้วตะแกรงเหล็ก) — แปลงคำพูดลูกค้าเป็นสเปกที่คิดราคาได้ */
export interface SteelmeshMatch {
  panel: string;     // เช่น "1.4 x 2.4 เมตร"
  wireSize: string;  // เช่น "4 มิล"
  post: string;      // เช่น "เสากลม 1 1/2 นิ้ว"
  panelQty: number;
  postQty: number;
}

/** ตัวเลือกเปรียบเทียบในใบเสนอราคาเดียว */
export interface PriceOption {
  label: string;     // เช่น "รุ่นลวด 4 มิล"
  price: PriceResult;
}
