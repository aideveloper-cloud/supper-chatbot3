import { env, aiMock } from '../env';
import {
  getCase, getOrCreateActiveCase, getLatestCase, updateCase, setStatus, addMessage,
  logEvent, setIntakeStage,
} from '../crm';
import { hook, identifyProduct, scoreLead, draftQuotation, evaluateBom, answerWithRag, answerWithRagVision, naturalize, collectFields } from '../ai/ai1';
import type { VisionImage } from '../claude';
import { priceQc } from '../ai/ai2';
import { productGate, matchCategory, categoryByKey, findProduct } from './approved';
import { getFlow } from '../categories-store';
import { checkerConfig } from '../price-rules-store';
import { priceProduct, priceStandard, applyDelivery, priceDoor, priceNetRoll, priceSteelmesh, priceSteelmeshOptions } from './bom';
import { lineReply, linePush } from '../line';
import { imagesFor } from '../images';
import { ruleBullets } from '../rules';
import { isQuestion, findAnswer, recordUnanswered, retrieveContext } from '../learning-store';
import { getPhrasing } from '../phrasing-store';
import { getBotSettings, shouldSendToCustomer } from '../bot-settings-store';
import { uid, now } from '../db';
import { fuzzyIncludes, normalizeUserText, textIncludes } from '../text-match';
import type { CaseRow, PriceResult, QualifyStep } from '../types';

type Reply = (msg: string, choices?: string[], images?: string[]) => Promise<void>;
type Answers = Record<string, string>;
type FlowRunOptions = { suppressDelivery?: boolean };

/** ลูกค้าขอรูปสินค้าไหม (คีย์เวิร์ดจาก rules/ai1-hook.md หัวข้อ "คำขอรูป") */
function isImageRequest(text: string): boolean {
  const kws = ruleBullets('ai1-hook', 'คำขอรูป');
  return kws.some((k) => k && textIncludes(text, k));
}

const QA_HOLDING = 'คำถามนี้ยังไม่มีข้อมูลยืนยันในระบบครับ เดี๋ยวผมส่งให้ทีมงานตรวจสอบและยืนยันกลับให้นะครับ';

function isGreeting(text: string): boolean {
  const t = normalizeUserText(text);
  const polite = '(?:ครับ|คับ|คับผม|ค่ะ|คะ|จ้า|จ้ะ|ฮะ)?';
  return new RegExp(`^(?:สวัสดี\\s*${polite}|หวัดดี\\s*${polite}|ดี\\s*${polite}|hello|hi|hey)[!,.。\\s🙏🙂😊]*$`, 'i').test(t);
}

/** คำเปิดบทสนทนา/small talk ที่ "ยังไม่ถามอะไรจริง" เช่น "สอบถามหน่อยครับ" "มีคนตอบไหมครับ"
 *  → จัดเป็น Greeting ห้ามตอบ error/holding (ต้องเป็นข้อความสั้น ไม่มีเนื้อหาสินค้า/สเปกตามหลัง) */
function isOpening(text: string): boolean {
  const t = normalizeUserText(text);
  if (!t || t.length > 25) return false;
  const core = t
    .replace(/(หน่อย|นะ|ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|ฮะ|ครัช)+$/g, '')
    .replace(/[\s!,.。?？🙏🙂😊]+$/g, '')
    .trim();
  return /^(?:(?:ขอ|รบกวน|ขอรบกวน)?สอบถาม(?:ข้อมูล)?|มี(?:คน|ใคร)(?:ตอบ|อยู่)?(?:ไหม|มั้ย)|ติดต่อสอบถาม)$/.test(core);
}

/** Greeting intent รวม (ทักทาย + คำเปิดบทสนทนา) — ลำดับสูงสุด ก่อน Product Inquiry / Q&A / Error */
function isGreetingIntent(text: string): boolean {
  return isGreeting(text) || isOpening(text);
}

function hasSpecificNetType(text: string): boolean {
  const t = normalizeUserText(text);
  return /ถี่ล่าง|ห่างบน|ช่องเท่า|ช่องเท่ากัน|ข้าวหลามตัด|chain|chainlink|รั้วถัก|พลาสติก|pp/i.test(t);
}

function isNetMenuRequest(text: string): boolean {
  const t = normalizeUserText(text);
  if (!t) return false;
  const compact = t.replace(/\s+/g, '');
  const asksInterest = /สนใจ|อยาก|ต้องการ|ขอ|สอบถาม|แนะนำ|ดู/.test(t);
  const hasSpecs = /\d|สูง|ความสูง|ราคา|เท่าไหร่|เท่าไร|เมตร|ซม|เซน/.test(t);
  const asksNet = /รั้ว\s*ตาข่าย|รั้วาข่าย|ตาข่าย|ลวด/.test(t);
  const genericFenceInterest = /^(?:สนใจ|อยากได้|ต้องการ|ขอ|สอบถาม)(?:สินค้า)?รั้ว(?:ครับ|คับ|ค่ะ|คะ)?$/.test(compact);
  const genericInterestOnly = /^(?:สนใจ|สนใจสินค้า|สนใจสินค้าหน่อย|สนใจหน่อย|อยากดูสินค้า|อยากได้สินค้า)(?:ครับ|คับ|ค่ะ|คะ)?$/.test(compact);
  return asksInterest && (asksNet || genericFenceInterest || genericInterestOnly) && !hasSpecificNetType(t) && !hasSpecs;
}

function shouldUseAdvisor(text: string): boolean {
  const t = normalizeUserText(text);
  if (!t) return false;
  return /(สนใจ|อยาก|ต้องการ|หา|ช่วย|แนะนำ|มีแบบ|แบบไหน|รุ่นไหน|รุ่นอะไร|ประเภทไหน|อะไรบ้าง|ใช้|ใช้งาน|ล้อม|กั้น|ทำรั้ว|รั้ว|ตาข่าย|ประตู|วีเชฟ|v\s*shape|สวน|ฟาร์ม|บ้าน|โรงงาน|โกดัง|เลี้ยงสัตว์|ไก่|เป็ด|วัว|สุนัข|หมา|ราคา|สเปก|ขนาด|จัดส่ง|ส่งของ|ติดตั้ง|รับประกัน|มัดจำ|ชำระ|ผ่อน|โอน|ติดต่อ|ผลงาน|สำรวจหน้างาน|เปิดกี่โมง|เวลาทำการ|สาขา|ที่อยู่|เบอร์|โทร|ร้าน)/.test(t);
}

function isBroadProductInterest(text: string): boolean {
  return /(สนใจ|อยากดู|อยากได้ข้อมูล|ขอข้อมูล|ช่วยแนะนำ|แนะนำหน่อย|ต้องการดู|หา)/.test(normalizeUserText(text));
}

function wantsProductOverview(text: string): boolean {
  return /(แบบไหน|แบบ.*บ้าง|รุ่นไหน|รุ่นอะไร|ประเภทไหน|มี.*อะไรบ้าง|มี.*แบบ|แนะนำ.*(รุ่น|แบบ|สินค้า))/.test(normalizeUserText(text));
}

function shouldAnswerBeforeQualify(text: string): boolean {
  return isQuestion(text) || wantsProductOverview(text);
}

function quickGreetingReply(): string {
  return 'สวัสดีค่ะ ร้านรั้วตาข่าย ยินดีให้บริการค่ะ';
}

const OUT_OF_SCOPE_REPLY = 'ขออภัยครับ ช่องทางนี้ผมดูแลเรื่องสินค้าและบริการของ K Garden เป็นหลัก เช่น รั้ว ตาข่าย ประตู งานติดตั้ง และการขอใบเสนอราคาครับ';

function isNetMeshSizeQuestion(text: string): boolean {
  const t = normalizeUserText(text);
  return /(ขนาดช่อง|ช่อง.*(?:เท่าไหร่|เท่าไร|อะไร|ไหน|แนะนำ)|รู.*ตาข่าย|ตา.*ตาข่าย)/.test(t);
}

function netMeshSizeAnswer(askChoice = false): string {
  return 'ต้องการช่องตาข่ายขนาดไหนครับ มี 4*6 นิ้ว, 4*4 นิ้ว, 2*4 นิ้ว ถ้าล้อมสัตว์เล็กแนะนำช่องถี่ ถ้าล้อมพื้นที่ทั่วไปใช้ช่องมาตรฐานได้ครับ';
}

function isVShapeInterest(text: string): boolean {
  const t = normalizeUserText(text).replace(/[\s-]/g, '');
  return /(วีเชฟ|vshape)/i.test(t);
}

function vShapeHeightPrompt(): string {
  return 'รั้วตะแกรงเหล็กรุ่น V Shape มีขนาดความสูง 1 เมตร, 1.2 เมตร, 1.5 เมตร, 2 เมตร และ 2.5 เมตรครับ\nลูกค้าสนใจใช้ความสูงเท่าไรครับ';
}

function isBusinessRelevant(text: string): boolean {
  return isGreetingIntent(text) || !!matchCategory(text) || shouldUseAdvisor(text) || isImageRequest(text) || RE_LOST_TO_COMPETITOR.test(text);
}

function isStaleIntake(c: CaseRow, ms = 30 * 60 * 1000): boolean {
  const t = Date.parse(c.updatedAt || c.createdAt || '');
  return Number.isFinite(t) && Date.now() - t > ms;
}

function categoryContext(categoryKey: string | null): string {
  const cat = categoryByKey(categoryKey);
  if (!cat) return '';
  const lines = [
    'กฎแหล่งข้อมูล: ใช้เฉพาะข้อมูลในบริบทนี้และฐานความรู้ของโปรเจกต์ ห้ามใช้ความรู้ภายนอก ห้ามเติมชนิดสินค้า/ตัวอย่าง/สเปกที่ไม่มีในโปรเจกต์',
    `หมวดที่ลูกค้าเลือก: ${cat.label} (${cat.key})`,
    `คำค้น/ชื่อเรียกที่เกี่ยวข้อง: ${cat.keywords.join(', ')}`,
  ];
  const products = cat.productCodes.map(findProduct).filter(Boolean);
  if (products.length) {
    lines.push('สินค้าในหมวดนี้:');
    for (const p of products) {
      lines.push(`- ${p!.name}${p!.aliases?.length ? ` (ชื่อเรียก: ${p!.aliases.join(', ')})` : ''}`);
    }
  }
  const flow = getFlow(cat);
  const optionSteps = flow.filter((s) => s.options?.length);
  if (optionSteps.length) {
    lines.push('ตัวเลือก/สเปกที่ระบบใช้ถามลูกค้าในหมวดนี้:');
    for (const s of optionSteps) lines.push(`- ${s.question}: ${s.options.join(', ')}`);
  }
  return lines.join('\n');
}

function categoryOverviewAnswer(categoryKey: string | null): string | null {
  const cat = categoryByKey(categoryKey);
  if (!cat) return null;

  if (cat.key === 'steelmesh') {
    return [
      'รั้วตะแกรงเหล็กเลือกได้หลัก ๆ ตามความหนาลวดครับ',
      '- 4 มม. รุ่นประหยัด',
      '- 6 มม. รุ่นแข็งแรง แนะนำเป็นตัวเริ่มต้นถ้ายังไม่แน่ใจ',
      '- 5 มม. เฉพาะแผงสีเทาเข้ม/เขียวเข้ม ใช้เสา 40x60 มม.',
      '',
      'ลูกค้าสนใจใช้ความสูงประมาณกี่เมตรครับ',
    ].join('\n');
  }

  const lines = [`สำหรับหมวด${cat.label} ตอนนี้ข้อมูลในระบบมีตัวเลือกหลัก ๆ ดังนี้ครับ`];
  const products = cat.productCodes.map(findProduct).filter(Boolean);
  if (products.length) {
    lines.push('รายการสินค้าใน catalog:');
    for (const p of products) lines.push(`- ${p!.name}`);
  }

  const flow = getFlow(cat);
  const optionSteps = flow.filter((s) =>
    s.options?.length && !/delivery|contact|name|quantity|province|site/.test(s.field),
  );
  if (optionSteps.length) {
    lines.push('สเปกที่เลือกได้:');
    for (const s of optionSteps) lines.push(`- ${FIELD_LABEL[s.field] || s.field}: ${s.options.join(', ')}`);
  }

  if (lines.length === 1) return null;
  lines.push('ลูกค้าจะนำไปใช้งานลักษณะไหนครับ เดี๋ยวผมช่วยเลือกสเปกที่เหมาะจากข้อมูลที่มีในระบบให้ครับ');
  return lines.join('\n');
}

/** ลองตอบคำถามจากฐานความรู้เท่านั้น (mock=คีย์เวิร์ด, live=RAG) — คืน true ถ้าตอบได้
 *  ไม่มี side-effect อื่น (ไม่เข้าคิว/ไม่โพสต์ holding) เพื่อให้ผู้เรียกควบคุม flow เองได้ */
async function answerFromKnowledge(c: CaseRow, text: string, reply: Reply): Promise<boolean> {
  if ((!c.category || c.category === 'steelmesh') && isVShapeInterest(text)) {
    await reply(vShapeHeightPrompt());
    logEvent(c.id, 'qa', `ตอบ V Shape แบบสั้นและถามความสูง: "${text.slice(0, 60)}"`, 'program');
    return true;
  }
  if (isNetMeshSizeQuestion(text)) {
    await reply(netMeshSizeAnswer());
    logEvent(c.id, 'qa', `ตอบขนาดช่องรั้วตาข่ายแบบ deterministic: "${text.slice(0, 60)}"`, 'program');
    return true;
  }
  if (wantsProductOverview(text)) {
    const overview = categoryOverviewAnswer(c.category);
    if (overview) {
      await reply(overview);
      logEvent(c.id, 'qa', `ตอบ overview จาก catalog/flow โปรเจกต์: "${text.slice(0, 60)}"`, 'program');
      return true;
    }
  }
  const direct = findAnswer(text, c.category);
  if (direct) {
    await reply(direct.answer, undefined, direct.images);
    logEvent(c.id, 'qa', `ตอบตรงจากฐานความรู้: "${direct.question}"`, 'program');
    return true;
  }
  if (!aiMock()) {
    try {
      const { context } = retrieveContext(text, c.category);
      if (!context.trim()) return false;
      const catContext = categoryContext(c.category);
      const fullContext = [context, catContext ? `ข้อมูลแคตตาล็อก/flow จากโปรเจกต์\n${catContext}` : ''].filter(Boolean).join('\n\n');
      const r = await answerWithRag(text, fullContext);
      if (r.can_answer && r.answer && r.answer.trim()) {
        await reply(r.answer.trim(), undefined, findAnswer(text, c.category)?.images);
        logEvent(c.id, 'qa', `RAG ตอบจากฐานความรู้: "${text.slice(0, 60)}"`, 'ai1');
        return true;
      }
    } catch (e) {
      logEvent(c.id, 'qa', `RAG error: ${(e as Error).message}`, 'ai1');
    }
    return false;
  }
  const hit = findAnswer(text, c.category);
  if (hit) {
    await reply(hit.answer, undefined, hit.images);
    logEvent(c.id, 'qa', `ตอบจากฐานความรู้: "${hit.question}"`, 'ai1');
    return true;
  }
  return false;
}

async function answerFromKnowledgeForCategory(c: CaseRow, text: string, categoryKey: string | null, reply: Reply): Promise<boolean> {
  const withCategory = { ...c, category: categoryKey } as CaseRow;
  return answerFromKnowledge(withCategory, text, reply);
}

// ลูกค้าแจ้งว่า "ตัดสินใจเลือกเจ้าอื่นแล้ว" (loss) — anchor ที่คำว่าเจ้าอื่น/ที่อื่น เพื่อกัน false positive
const RE_LOST_TO_COMPETITOR = /(ได้|เอา|ใช้|สั่ง|ไป|เลือก|ตกลง|ตัดสินใจ|ปิดดีล|ซื้อ).{0,12}(เจ้าอื่น|ที่อื่น|รายอื่น|ยี่ห้ออื่น|อีกเจ้า|อีกร้าน|แบรนด์อื่น)|เจ้าอื่นไปแล้ว|ได้เจ้าอื่น|ได้ที่อื่น/;

/** ลูกค้าบอกว่าเลือกเจ้าอื่น → ขอบคุณ + ถามเหตุผล 4P (Product/Price/Promotion/Place) แล้วรอคำตอบ */
async function handleLostToCompetitor(c: CaseRow, reply: Reply) {
  setStatus(c.id, 'await_loss_reason', 'ลูกค้าแจ้งเลือกผู้ขายรายอื่น', 'customer');
  logEvent(c.id, 'loss', 'ลูกค้าแจ้งว่าได้เจ้าอื่นแล้ว — ขอเหตุผลเปรียบเทียบ 4P', 'ai1');
  await reply(
    'ขอบคุณมากครับ 🙏 โอกาสหน้าสามารถสอบถามเข้ามาได้ใหม่นะครับ\n\n' +
    'รบกวนขอความเห็นสักนิดเพื่อให้เราพัฒนาให้ดีขึ้นนะครับ — ที่เลือกเจ้าอื่นเพราะด้านไหนเป็นหลัก และต่างกับของเราอย่างไรบ้างครับ?',
  );
}

/** เก็บคำตอบเหตุผลที่เลือกเจ้าอื่น (เดา 4P คร่าว ๆ) แล้วปิดเคสเป็น loss + ขอบคุณ */
async function handleLossReason(c: CaseRow, text: string, reply: Reply) {
  const t = text.toLowerCase();
  const tags: string[] = [];
  if (/ราคา|แพง|ถูก|ลดราคา|งบ/.test(t)) tags.push('Price');
  if (/โปร|ส่วนลด|ของแถม|แถม|โปรโมชัน/.test(t)) tags.push('Promotion');
  if (/ใกล้|ส่ง|ติดตั้ง|บริการ|พื้นที่|ทำเล|ขนส่ง|รับเอง/.test(t)) tags.push('Place');
  if (/แบบ|สเปก|คุณภาพ|วัสดุ|สินค้า|รุ่น|ดีไซน์|ทน/.test(t)) tags.push('Product');
  const tagStr = tags.length ? ` [${tags.join('/')}]` : '';
  updateCase(c.id, { notes: `${c.notes ? c.notes + ' | ' : ''}เหตุผลเลือกเจ้าอื่น${tagStr}: ${text}` });
  logEvent(c.id, 'loss_reason', `${text}${tagStr}`, 'customer');
  setStatus(c.id, 'rejected', `ปิดเคส — เลือกผู้ขายรายอื่น${tagStr}`, 'program');
  await reply('ขอบคุณสำหรับความเห็นมากครับ 🙏 เราจะนำไปปรับปรุงให้ดียิ่งขึ้น โอกาสหน้ายินดีดูแลใหม่นะครับ 😊');
}

/** AI Learning (ใช้ตอน HOOK/CHOICE): ตอบคำถาม — ตอบไม่ได้ ห้ามเดา → เก็บคิว + แจ้งกำลังตรวจสอบ
 *  คืน 'answered' | 'queued' = จัดการเป็น Q&A แล้ว · null = ไม่ใช่คำถาม ปล่อยให้ flow เดินปกติ */
async function handleQuestion(c: CaseRow, text: string, reply: Reply): Promise<'answered' | 'queued' | null> {
  if (!isQuestion(text)) return null;
  if (await answerFromKnowledge(c, text, reply)) return 'answered';
  recordUnanswered(text, c.id, c.lineUserId, c.category);
  logEvent(c.id, 'learning', `❓ ตอบไม่ได้ (ไม่มีในฐานความรู้) → เข้าคิวให้ทีมสอน: "${text.slice(0, 120)}"`, 'ai1');
  await reply(QA_HOLDING);
  return 'queued';
}

/** ลูกค้าส่งรูปมาถาม → Vision (live) อ่านรูป+ฐานความรู้แล้วตอบ; ไม่รู้/mock = เข้าคิวพร้อมรูป (ห้ามเดา) */
async function handleImageQuestion(c: CaseRow, text: string, images: VisionImage[], dataUrls: string[], reply: Reply) {
  const HOLDING_IMG = 'ได้รับรูปแล้วครับ เดี๋ยวผมส่งให้ทีมงานตรวจสอบรายละเอียดจากรูป และยืนยันข้อมูลที่ถูกต้องกลับให้นะครับ';
  if (!aiMock()) {
    try {
      const { context } = retrieveContext(text || 'ลูกค้าส่งรูปสินค้ามาถาม', c.category);
      const r = await answerWithRagVision(text, context, images);
      if (r.can_answer && r.answer && r.answer.trim()) {
        const kbImg = text ? findAnswer(text, c.category)?.images : undefined;
        await reply(r.answer.trim(), undefined, kbImg);
        logEvent(c.id, 'qa', 'RAG+Vision: ตอบจากรูป + ฐานความรู้', 'ai1');
        return;
      }
    } catch (e) {
      logEvent(c.id, 'qa', `Vision error → เข้าคิว: ${(e as Error).message}`, 'ai1');
    }
  }
  // mock หรือ vision ตอบไม่ได้ → เข้าคิวพร้อมรูปให้ทีมงานดูและสอน (ห้ามเดา)
  recordUnanswered(text || '(ลูกค้าส่งรูปมาถาม)', c.id, c.lineUserId, c.category, dataUrls);
  await reply(HOLDING_IMG);
  logEvent(c.id, 'learning', '❓ คำถามมีรูป → เข้าคิวให้ทีมดูรูปและสอน', 'ai1');
}

/** หลังเสนอราคา: เก็บชื่อ-เบอร์จากลูกค้า · ถ้ายังไม่ให้ → ตอบคำถาม (ถ้ามี) แล้วชวนขอเบอร์อย่างสุภาพ */
async function handleContactReply(c: CaseRow, text: string, reply: Reply) {
  const phone = (text.match(/0\d[\d\- ]{7,}/) || [])[0];
  if (phone) {
    const contact = phone.replace(/\D/g, '');
    const name = text.replace(/0\d[\d\- ]{7,}/, '').replace(/ชื่อ|เบอร์|โทร|ครับ|ค่ะ|คะ/g, '').trim();
    updateCase(c.id, { contact, customerName: name || c.customerName });
    logEvent(c.id, 'contact', `ลูกค้าให้ข้อมูลติดต่อหลังเสนอราคา: ${name || '-'} ${contact}`, 'customer');
    setStatus(c.id, 'sent', 'ได้ข้อมูลติดต่อแล้ว', 'program');
    await reply('ขอบคุณครับ ได้รับชื่อและเบอร์ติดต่อแล้ว เดี๋ยวทีมงานติดต่อกลับเพื่อดูแลรายละเอียดต่อให้ครับ');
    return;
  }
  if (await handleSteelmeshCheaperReply(c, text, reply)) return;
  // ยังไม่ให้เบอร์ → ถ้าเป็นคำถามก็ตอบให้ก่อน แล้วชวนขอเบอร์อีกครั้งอย่างสุภาพ (ไม่กดดัน)
  if (isQuestion(text)) await answerFromKnowledge(c, text, reply);
  await reply('รบกวนขอชื่อและเบอร์ติดต่อกลับด้วยครับ เดี๋ยวทีมงานช่วยดูรายละเอียดและยืนยันรายการให้ครับ');
}

function isCheaperRequest(text: string): boolean {
  return /(ถูกกว่า|ถูกลง|ราคาถูก|ประหยัด|ลดราคา|ลดได้|แพง|งบ|4\s*มิล|สี่\s*มิล)/.test(text);
}

function formatBaht(n: number): string {
  return Math.round(Number(n) || 0).toLocaleString('th-TH');
}

function formatUnitBaht(n: number): string {
  const v = Number(n) || 0;
  return Number.isInteger(v)
    ? v.toLocaleString('th-TH')
    : v.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function steelmeshQuoteMd(c: CaseRow, price: PriceResult, quoteNo: string): string {
  const rows = price.lines.map((l) => `| ${l.item} | ${l.qty} ${l.unit} | ${formatUnitBaht(l.unitCost)} | ${formatBaht(l.lineCost)} |`).join('\n');
  return `# ใบเสนอราคา ${quoteNo}
ลูกค้า: ${c.customerName || '-'} ${c.contact ? '(' + c.contact + ')' : ''}
รายการ: ${price.productName}

| รายการ | จำนวน | ราคา/หน่วย | รวม |
| :-- | :-- | --: | --: |
${rows}

**รวม ${formatBaht(price.grandTotal ?? price.total)} บาท**

_ตัวเลือกนี้เป็นราคาเบื้องต้นจาก Price Checker · ทีมงานสามารถยืนยันสต็อก/รายละเอียดก่อนสั่งซื้อ_`;
}

function steelmeshCheaperLine(price: PriceResult): string {
  const grand = price.grandTotal ?? price.total;
  const detailLines = (price.lines || []).map((l) =>
    `${l.item} ${l.qty} ${l.unit} * ${formatUnitBaht(l.unitCost)} บาท/${l.unit} = ${formatBaht(l.lineCost)} บาท`
  );
  return [
    'ได้ครับ ถ้าต้องการประหยัดลง ผมเสนอรุ่น V Shape ลวด 4 มิลให้ครับ',
    ...detailLines,
    '',
    `รวมยอด ${formatBaht(grand)} บาทครับ`,
    'รุ่น 6 มิลจะแข็งแรงกว่า ส่วน 4 มิลจะช่วยประหยัดงบได้ครับ',
    'สนใจรับตัว 4 มิล หรือให้ผมยืนยันรายละเอียดเพิ่มเติม แจ้งได้เลยครับ',
  ].filter(Boolean).join('\n');
}

async function handleSteelmeshCheaperReply(c: CaseRow, text: string, reply: Reply): Promise<boolean> {
  if (c.category !== 'steelmesh' || !isCheaperRequest(text)) return false;
  const answers: Answers = JSON.parse(c.answers || '{}');
  const current = c.bomJson ? JSON.parse(c.bomJson) as PriceResult : null;
  const currentWire = `${current?.match?.wireSize || answers.wire || ''}`;
  if (/4/.test(currentWire)) {
    await reply('ตอนนี้เป็นรุ่น V Shape ลวด 4 มิล ซึ่งเป็นตัวเลือกประหยัดสุดใน flow นี้แล้วครับ หากต้องการลดงบเพิ่ม อาจต้องให้ทีมงานช่วยดูสเปกหน้างานหรือปรับรายละเอียดเพิ่มเติมครับ');
    logEvent(c.id, 'quote', 'ลูกค้าถามหาราคาถูกกว่า แต่ใบล่าสุดเป็นลวด 4 มิลแล้ว', 'program');
    return true;
  }

  try {
    const price = priceSteelmesh({ ...answers, model: answers.model || 'V Shape', wire: '4 มิล' });
    const cc = checkerConfig('steelmesh');
    if (cc.roundTo && cc.roundTo >= 1) {
      const g = price.grandTotal ?? price.total;
      price.grandTotal = Math.round(g / cc.roundTo) * cc.roundTo;
    }
    const qc = await priceQc(price, 'steelmesh');
    if (!qc.pass) {
      setStatus(c.id, 'await_qc_fix', qc.issues.join('; '), 'program');
      await reply('มีตัวเลือกประหยัดกว่านี้ครับ แต่ผมขอให้ทีมงานช่วยตรวจราคาให้ถูกต้องก่อน แล้วจะยืนยันกลับให้นะครับ');
      logEvent(c.id, 'price_qc', `ตัวเลือก 4 มิลไม่ผ่าน QC: ${qc.issues.join('; ')}`, 'ai2');
      return true;
    }

    const grand = price.grandTotal ?? price.total;
    const quoteNo = 'QT-' + uid('').slice(0, 6).toUpperCase();
    const line = steelmeshCheaperLine(price);
    const md = steelmeshQuoteMd(c, price, quoteNo);
    const installJob = isInstallJob(c, price);
    const overThreshold = grand > env.threshold;
    const needsApproval = overThreshold || installJob ? 1 : 0;
    const approvalReason = installJob ? 'งานติดตั้ง — ต้องอนุมัติทุกครั้ง' : `ยอด ${grand} เกินเกณฑ์ ${env.threshold}`;
    updateCase(c.id, { quoteNo, quoteMd: md, lineMessage: line, bomJson: JSON.stringify(price), total: grand, needsApproval, qcPass: 1, qcIssues: '[]' });
    logEvent(c.id, 'quote', `เสนอทางเลือกประหยัด: V Shape ลวด 4 มิล ${quoteNo} ยอด ${grand} บาท`, 'program');
    if (needsApproval) {
      setStatus(c.id, 'await_approval', approvalReason, 'program');
      await reply('มีตัวเลือก V Shape ลวด 4 มิลที่ประหยัดลงได้ครับ แต่ยอด/เงื่อนไขนี้ต้องให้ทีมงานอนุมัติและยืนยันก่อน เดี๋ยวผมส่งต่อให้ตรวจสอบครับ');
      return true;
    }
    await reply(line);
    setStatus(c.id, 'await_contact', 'เสนอทางเลือกประหยัด 4 มิลแล้ว รอลูกค้าให้ชื่อ-เบอร์', 'program');
    return true;
  } catch (e) {
    setStatus(c.id, 'await_price_review', `คิดราคา 4 มิลอัตโนมัติไม่ได้: ${(e as Error).message}`, 'program');
    await reply('มีตัวเลือกประหยัดกว่านี้ครับ แต่สเปกนี้ต้องให้ทีมงานช่วยยืนยันราคา 4 มิลก่อน เดี๋ยวผมส่งต่อให้ตรวจสอบนะครับ');
    return true;
  }
}

/** งานติดตั้ง (รั้ว/ประตู) → ต้องให้คนอนุมัติทุกครั้ง แม้ยอดต่ำกว่าเกณฑ์ */
function isInstallJob(c: CaseRow, price?: PriceResult): boolean {
  if (price && /รวมติดตั้ง/.test(price.deliveryMethod || '')) return true;
  const v = String((JSON.parse(c.answers || '{}') as Answers).install || '');
  return /ติดตั้ง/.test(v) && !/ไม่|อย่างเดียว|เฉพาะสินค้า|รับเอง|รับสินค้า/.test(v);
}

function priceHoldMessage(c: CaseRow): string {
  if (['await_approval', 'await_price_review', 'await_qc_fix'].includes(c.status))
    return 'รับทราบค่ะ เดี๋ยวทางร้าน ทำใบเสนอราคาให้นะคะ คุณลูกค้า';
  return 'รับทราบค่ะ เดี๋ยวทางร้าน ทำใบเสนอราคาให้นะคะ คุณลูกค้า';
}

async function replyPriceStatus(c: CaseRow, reply: Reply): Promise<boolean> {
  if (!['await_approval', 'await_price_review', 'await_qc_fix'].includes(c.status)) return false;
  await reply(priceHoldMessage(c));
  logEvent(c.id, 'price_status', `แจ้งลูกค้าสถานะราคา: ${c.status}`, 'program');
  return true;
}

// ───────── เครื่องเดินงานตาม flow (state machine) ─────────

/** ลูกค้าส่งข้อความเข้ามา (จาก LINE webhook หรือ simulator)
 *  ขั้น intake แบ่งเป็น 3 จังหวะ: HOOK → CHOICE → QUALIFY ก่อนเข้า flow ราคา */
export async function onCustomerMessage(lineUserId: string, text: string, replyToken?: string, incomingImages?: VisionImage[], opts?: FlowRunOptions) {
  // ผูกกับเคสเดิม ถ้าลูกค้ากำลังตอบเหตุผล loss หรือเพิ่งแจ้งว่าได้เจ้าอื่น (กันเปิดเคสใหม่ทับเคสที่เพิ่งเสนอราคา)
  const isLossSignal = !(incomingImages && incomingImages.length) && RE_LOST_TO_COMPETITOR.test(text);
  const latest = getLatestCase(lineUserId);
  const c0 = (latest && latest.status !== 'rejected' && (latest.status === 'await_loss_reason' || isLossSignal))
    ? latest
    : getOrCreateActiveCase(lineUserId);
  const dataUrls = (incomingImages || []).map((im) => `data:${im.mediaType};base64,${im.data}`);
  addMessage(c0.id, 'customer', text, undefined, dataUrls.length ? dataUrls : undefined);

  const t0 = Date.now();
  let delayed = false;
  const reply = async (msg: string, choices?: string[], images?: string[]) => {
    // หน่วงให้ครบ "เวลาตอบขั้นต่ำ" ก่อนตอบครั้งแรก (ให้ดูเป็นธรรมชาติเหมือนคนพิมพ์)
    if (!delayed) {
      delayed = true;
      const wait = getBotSettings().replyDelaySec * 1000 - (Date.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    addMessage(c0.id, 'ai1', msg, choices, images); // บันทึกในระบบเสมอ (ให้เห็นในแอดมิน/ทดลองคุย)
    // ส่งให้ลูกค้าจริงเฉพาะโหมด "ตอบเลย" (live) · โหมด "เรียนรู้" (learn) เก็บไว้ในระบบไม่ส่งออก
    if (shouldSendToCustomer() && !opts?.suppressDelivery) {
      if (replyToken) {
        const replied = await lineReply(replyToken, msg, choices, images);
        if (!replied) await linePush(lineUserId, msg, choices, images);
      } else {
        await linePush(lineUserId, msg, choices, images);
      }
    }
  };

  // ── ลูกค้าส่ง "รูป" มา (พร้อม/แทนคำถาม) → AI Learning ด้วย Vision (ห้ามเดา) ──
  if (incomingImages && incomingImages.length) {
    await handleImageQuestion(c0, text || '', incomingImages, dataUrls, reply);
    return getCase(c0.id)!;
  }

  // ── ลูกค้าตอบเหตุผลที่เลือกเจ้าอื่น (เก็บ feedback แล้วปิดเคสเป็น loss) ──
  if (c0.status === 'await_loss_reason') {
    await handleLossReason(c0, text, reply);
    return getCase(c0.id)!;
  }

  // ── ลูกค้าแจ้งว่าได้เจ้าอื่นแล้ว → ขอบคุณ + ถามเหตุผลเปรียบเทียบ 4P ──
  if (isLossSignal) {
    await handleLostToCompetitor(c0, reply);
    return getCase(c0.id)!;
  }

  // ── หลังเสนอราคา: รอลูกค้าให้ชื่อ-เบอร์ ──
  if (c0.status === 'await_contact') {
    await handleContactReply(c0, text, reply);
    return getCase(c0.id)!;
  }

  // ── เคสคำนวณราคาแล้ว แต่รออนุมัติ/รอทีมตรวจ: ห้ามเปิด Q&A ถามข้อมูลซ้ำ ──
  if (await replyPriceStatus(c0, reply)) return getCase(c0.id)!;

  // ── ลูกค้าถามราคาอีกครั้งระหว่าง state machine กำลังเดิน → เดินต่อให้จบก่อนตอบ ──
  if (isPriceIntent(text) && ['scoring', 'product_gate', 'pricing', 'price_qc', 'drafting', 'sending'].includes(c0.status)) {
    await advance(c0.id, opts, reply);
    const latestAfterAdvance = getCase(c0.id)!;
    if (await replyPriceStatus(latestAfterAdvance, reply)) return getCase(c0.id)!;
    return latestAfterAdvance;
  }

  // ถ้าเคสค้างอยู่ใน qualify นานแล้ว แล้วลูกค้ากลับมาทักใหม่ ให้เริ่มบริบทใหม่แทนการเอา "สวัสดี" ไปบันทึกเป็นคำตอบ field
  if (c0.status === 'intake' && c0.intakeStage === 'qualify' && c0.pendingField && isGreetingIntent(text) && isStaleIntake(c0)) {
    const resetPatch: Partial<CaseRow> = {
      category: '', answers: '{}', pendingField: null, productQuery: '', productCode: null,
      matchConfidence: 0, quantity: 0, unit: '', notes: '', infoComplete: 0,
    };
    updateCase(c0.id, resetPatch);
    setIntakeStage(c0.id, 'hook');
    Object.assign(c0, resetPatch, { intakeStage: 'hook' });
    logEvent(c0.id, 'intake', 'รีเซ็ต intake เพราะลูกค้ากลับมาทักใหม่หลังเคสค้าง qualify นาน', 'program');
  }

  const stage = c0.intakeStage || 'hook';

  if (c0.status === 'intake' && isNetMenuRequest(text)) {
    const resetPatch: Partial<CaseRow> = {
      category: 'net', answers: '{}', pendingField: null, productQuery: '', productCode: null,
      matchConfidence: 0, quantity: 0, unit: '', notes: '', infoComplete: 0,
    };
    updateCase(c0.id, resetPatch);
    setIntakeStage(c0.id, 'qualify');
    Object.assign(c0, resetPatch, { intakeStage: 'qualify' });
    await askNextQualify(c0.id, reply, opts);
    logEvent(c0.id, 'intake', 'รั้วตาข่าย menu request → ถามเลือกรุ่นทันที', 'program');
    return getCase(c0.id)!;
  }

  // ── ลูกค้าขอรูปสินค้า (ได้ทุกจังหวะของ intake) ──
  if (c0.status === 'intake' && isImageRequest(text)) {
    const cat = categoryByKey(c0.category);
    const imgs = imagesFor(cat?.key);
    if (stage === 'qualify' && c0.pendingField) {
      // เลือกหมวดแล้ว → ส่งรูปหมวดนั้น + ถามคำถามที่ค้างอยู่ต่อ (คำถามเดียว)
      const step = getFlow(cat!).find((s) => s.field === c0.pendingField);
      await reply(`ได้เลยครับ 😊 ส่งรูปตัวอย่าง “${cat?.label}” ให้ดูก่อนนะครับ\n\n${step ? step.question : 'สนใจรายละเอียดเพิ่มเติมไหมครับ'}`, step?.options?.length ? step.options : undefined, imgs);
    } else {
      // ยังไม่เลือกหมวด → ส่งรูปรวม + ชวนบอกสินค้าที่สนใจ (conversational ไม่ยัดปุ่มเมนู)
      await reply('ได้เลยครับ 😊 ผมส่งรูปตัวอย่างสินค้าให้ดูก่อนนะครับ\n\nหลังจากดูรูปแล้ว สนใจสินค้าตัวไหนเป็นพิเศษ บอกได้เลยครับ', undefined, imgs);
      if (stage === 'hook') setIntakeStage(c0.id, 'choice');
    }
    logEvent(c0.id, 'image', `ส่งรูป ${imgs.length} รูป (${cat?.label || 'รวม'}) ตามคำขอลูกค้า`, 'ai1');
    return getCase(c0.id)!;
  }

  // ── HOOK: ทักทาย จับ intent (ไม่ถามข้อมูล) แล้วแสดงปุ่มเลือกหมวด ──
  if (stage === 'hook') {
    const cat = matchCategory(text);
    if (cat && shouldUseAdvisor(text)) {
      updateCase(c0.id, { category: cat.key, answers: '{}', pendingField: null });
      setIntakeStage(c0.id, 'qualify');
      // Collector: ลูกค้าอาจระบุสเปกมาพร้อมตอนทักครั้งแรก (เช่น "สนใจรั้วตาข่าย สูง 1.5 ยาว 100")
      await collectExtraFields(c0.id, text);
      if (await askVShapeHeightIfNeeded(c0.id, text, reply)) return getCase(c0.id)!;
      if (!isPriceIntent(text) && shouldAnswerBeforeQualify(text) && await answerFromKnowledgeForCategory(c0, text, cat.key, reply)) {
        primeNextQualifyField(c0.id);
        logEvent(c0.id, 'advisor', `ตอบแนะนำหมวด ${cat.label} ก่อนเข้า flow`, 'ai1');
        return getCase(c0.id)!;
      }
      // คุยต่อแบบ conversational: ถามฟิลด์ถัดไปที่ยังขาด (ไม่ตกไปโชว์เมนู)
      await askNextQualify(c0.id, reply, opts);
      return getCase(c0.id)!;
    }
    if (isGreetingIntent(text)) {
      await reply(quickGreetingReply());
      setIntakeStage(c0.id, 'choice');
      logEvent(c0.id, 'intake', 'HOOK → fast greeting ไม่เรียก AI', 'program');
      return getCase(c0.id)!;
    }
    if (!cat && !isBusinessRelevant(text)) {
      await reply(OUT_OF_SCOPE_REPLY);
      setIntakeStage(c0.id, 'choice');
      logEvent(c0.id, 'boundary', `ข้อความนอกบริบท ไม่ส่งเข้า AI: "${text.slice(0, 80)}"`, 'program');
      return getCase(c0.id)!;
    }
    // ถ้าเป็น "คำถาม/ขอคำแนะนำ" ที่ไม่ใช่ความสนใจในหมวดสินค้า → AI Learning (ตอบจากฐานความรู้ หรือเก็บคิว)
    if (!cat) {
      // Greeting/คำเปิดบทสนทนา = ลำดับสูงสุด → ข้าม Q&A/holding ตกไปทักทายด้านล่าง
      const qa = shouldUseAdvisor(text) ? await handleQuestion(c0, text, reply) : null;
      if (qa) {
        setIntakeStage(c0.id, 'choice');
        return getCase(c0.id)!;
      }
      // ข้อความเกี่ยวกับสินค้า/บริการอาจไม่ได้ลงท้ายเป็นคำถาม เช่น "ขอราคา"
      // ให้ค้น Data ก่อนส่งเข้า flow ทักทาย
      if (!isGreetingIntent(text) && shouldUseAdvisor(text) && await answerFromKnowledge(c0, text, reply)) {
        setIntakeStage(c0.id, 'choice');
        return getCase(c0.id)!;
      }
    }
    // เฟส 2: ทักทายแบบ conversational (ไม่ยัดปุ่มเมนู) — ให้ลูกค้าพิมพ์สินค้าที่สนใจมาเอง
    const h = await hook(c0, text);
    await reply(h.reply);
    setIntakeStage(c0.id, 'choice');
    logEvent(c0.id, 'intake', 'HOOK → ทักทาย ชวนบอกสินค้าที่สนใจ (CHOICE)', 'ai1');
    return getCase(c0.id)!;
  }

  // ── CHOICE: ลูกค้าเลือกหมวด (map กับ catalog อนุมัติ) ──
  if (stage === 'choice') {
    const cat = matchCategory(text);
    if (!cat) {
      // ลูกค้าทักซ้ำ/เปิดบทสนทนาระหว่างรอเลือกหมวด → ทักทายต่อ ห้ามตอบ error/holding/บังคับเลือกหมวด
      if (isGreetingIntent(text)) {
        await reply(quickGreetingReply());
        logEvent(c0.id, 'intake', 'CHOICE → fast greeting ไม่เรียก AI', 'program');
        return getCase(c0.id)!;
      }
      if (!isBusinessRelevant(text)) {
        await reply(OUT_OF_SCOPE_REPLY);
        logEvent(c0.id, 'boundary', `ข้อความนอกบริบท ไม่ส่งเข้า AI: "${text.slice(0, 80)}"`, 'program');
        return getCase(c0.id)!;
      }
      // คำถามต้องตอบจาก Data ก่อนเสมอ; ถ้าไม่มีข้อมูลจึงเข้าคิวให้ทีมสอน
      const qa = shouldUseAdvisor(text) ? await handleQuestion(c0, text, reply) : null;
      if (qa) {
        return getCase(c0.id)!;
      }
      // ข้อความเกี่ยวกับสินค้า/บริการที่ไม่อยู่ในรูปประโยคคำถาม เช่น "ขอราคา"
      if (shouldUseAdvisor(text) && await answerFromKnowledge(c0, text, reply)) {
        return getCase(c0.id)!;
      }
      // ไม่ใช่หมวดและไม่ใช่คำถาม: ให้ AI คุยต่ออย่างเป็นธรรมชาติ ไม่ล็อกลูกค้าไว้กับ flow
      const h = await hook(c0, text);
      await reply(h.reply);
      logEvent(c0.id, 'intake', 'CHOICE → AI สนทนาต่อเมื่อยังระบุหมวดไม่ได้', 'ai1');
      return getCase(c0.id)!;
    }
    updateCase(c0.id, { category: cat.key, answers: '{}', pendingField: null });
    logEvent(c0.id, 'choice', `ลูกค้าเลือกหมวด: ${cat.label} (${cat.key})`, 'customer');
    setIntakeStage(c0.id, 'qualify');
    // Collector: ดึงสเปกที่ลูกค้าระบุมาพร้อมกับการบอกหมวด → จะได้ไม่ถามซ้ำ
    await collectExtraFields(c0.id, text);
    if (await askVShapeHeightIfNeeded(c0.id, text, reply)) return getCase(c0.id)!;
    if (!isPriceIntent(text) && shouldAnswerBeforeQualify(text) && await answerFromKnowledgeForCategory(c0, text, cat.key, reply)) {
      primeNextQualifyField(c0.id);
      logEvent(c0.id, 'advisor', `ตอบแนะนำหมวด ${cat.label} ก่อนถาม qualify`, 'ai1');
      return getCase(c0.id)!;
    }
    // ถ้าเป็นการเลือกหมวดสั้น ๆ จริง ๆ จึงถามคำถามแรกแบบเป็นธรรมชาติ
    await askNextQualify(c0.id, reply, opts);
    return getCase(c0.id)!;
  }

  // ── QUALIFY: เดินตาม flow คำถามของหมวด (rule-based) ──
  await recordAndAskQualify(c0.id, text, reply, opts);
  return getCase(c0.id)!;
}

// ───────── ตัวช่วยขั้น QUALIFY (เดินตาม flow ต่อหมวด) ─────────

/** หาคำถามถัดไปที่ยังไม่ได้ตอบ (ข้ามคำถามที่เงื่อนไข showIf ไม่ผ่าน) */
function nextStep(flow: QualifyStep[], answers: Answers, categoryKey = ''): QualifyStep | null {
  for (const s of flow) {
    if (shouldSkipStep(categoryKey, s, answers)) continue;
    // รั้วตาข่าย: ถ้าลูกค้าให้ "ความยาวพื้นที่รวม" เป็นเมตรแล้ว
    // ไม่ต้องถามความยาวต่อม้วน เพราะใบ calculation ใช้สูตร 50 ม. ก่อน + เศษ 30 ม.
    if (categoryKey === 'net' && s.field === 'length' && isMeterQuantity(answers.quantity)) continue;
    if (s.required !== false && !answers[s.field]) return s;
  }
  return null;
}

function shouldSkipStep(categoryKey: string, step: QualifyStep | undefined, answers: Answers): boolean {
  if (!step) return false;
  if (step.showIf && answers[step.showIf.field] !== step.showIf.equals) return true;
  if (categoryKey === 'net' && step.field === 'mesh' && /ถี่ล่าง|ห่างบน/.test(answers.type || '')) return true;
  return false;
}

async function askVShapeHeightIfNeeded(id: string, text: string, reply: Reply): Promise<boolean> {
  if (!isVShapeInterest(text)) return false;
  const c = getCase(id)!;
  if (c.category !== 'steelmesh') return false;
  const answers: Answers = JSON.parse(c.answers || '{}');
  answers.model = answers.model || 'V Shape';
  if (answers.height) {
    updateCase(id, { answers: JSON.stringify(answers) });
    return false;
  }
  updateCase(id, { answers: JSON.stringify(answers), pendingField: 'height', infoComplete: 0 });
  await reply(vShapeHeightPrompt());
  logEvent(id, 'qualify', 'V Shape interest → ถามความสูงแบบสั้น', 'program');
  return true;
}

function normalizeAnswer(step: QualifyStep, text: string): string {
  const t = text.trim();
  if (step.options && step.options.length) {
    const mapped = optionMatch(step, t);
    if (mapped) return mapped;
    // ตรงเป๊ะก่อน — กันกรณี "ไม่ติดตั้ง" ไปแมตช์ substring "ติดตั้ง"
    const exact = step.options.find((o) => o === t);
    if (exact) return exact;
    // ตัวเลือกที่อยู่ในข้อความ — เลือกตัวที่ยาวสุด (เฉพาะเจาะจงสุด)
    const contained = step.options.filter((o) => t.includes(o)).sort((a, b) => b.length - a.length);
    if (contained.length) return contained[0];
    // ลูกค้าพิมพ์บางส่วนของตัวเลือก
    const partial = step.options.find((o) => o.includes(t));
    return partial || t;
  }
  return t;
}

function optionMatch(step: QualifyStep, text: string): string | null {
  const t = text.trim();
  if (!step.options?.length) return null;
  const exact = step.options.find((o) => o === t);
  if (exact) return exact;
  const nt = normalizeChoiceText(t);
  const normExact = step.options.find((o) => normalizeChoiceText(o) === nt);
  if (normExact) return normExact;
  const normContained = step.options
    .filter((o) => {
      const no = normalizeChoiceText(o);
      return no && (nt.includes(no) || no.includes(nt));
    })
    .sort((a, b) => normalizeChoiceText(b).length - normalizeChoiceText(a).length)[0];
  if (normContained) return normContained;
  const contained = step.options.filter((o) => t.includes(o)).sort((a, b) => b.length - a.length)[0];
  if (contained) return contained;
  const partial = step.options.find((o) => o.includes(t));
  if (partial) return partial;
  if (step.field === 'install') {
    if (/ไม่ติดตั้ง|ไม่เอาติดตั้ง|เฉพาะสินค้า|เอาแค่ของ|ซื้อของ|สินค้าอย่างเดียว/.test(t))
      return step.options.find((o) => /ไม่ติดตั้ง|เฉพาะสินค้า|สินค้า/.test(o)) || null;
    if (/รวมติดตั้ง|ติดตั้งด้วย|พร้อมติดตั้ง|เอาติดตั้ง|ติดตั้ง/.test(t))
      return step.options.find((o) => /รวมติดตั้ง|ติดตั้ง/.test(o) && !/ไม่|เฉพาะ/.test(o)) || null;
  }
  if (step.field === 'delivery') {
    if (/ปลายทาง|cod|ส่ง|จัดส่ง/.test(t))
      return step.options.find((o) => /ปลายทาง|ส่ง/.test(o)) || null;
    if (/รับเอง|มารับ|ไปรับ|รับที่ร้าน/.test(t))
      return step.options.find((o) => /รับเอง|มารับ/.test(o)) || null;
  }
  if (step.field === 'type') {
    const pick = (...patterns: RegExp[]) => step.options.find((o) => patterns.some((re) => re.test(o))) || null;
    if (/ถี่ล่าง|ห่างบน/.test(t)) return pick(/ถี่ล่าง|ห่างบน/);
    if (/ช่องเท่า|ช่องเท่ากัน/.test(t)) return pick(/ช่องเท่า/);
    if (/ข้าวหลามตัด|chain|chainlink|รั้วถัก/.test(t)) return pick(/ข้าวหลามตัด/);
    if (/พลาสติก|pp/i.test(t)) return pick(/พลาสติก|PP/i);
    if (/ลวดตาข่าย/.test(t)) return step.options.find((o) => o.includes('ลวดตาข่าย')) || null;
  }
  return null;
}

function normalizeChoiceText(text: unknown): string {
  return (text ?? '').toString().toLowerCase()
    .replace(/[×*xX]/g, 'x')
    .replace(/\s+/g, '')
    .trim();
}

function isMeterQuantity(val?: string): boolean {
  const t = val || '';
  return /เมตร|ม\./.test(t) && !/ม้วน/.test(t);
}

function hasPositiveNumber(text: string): boolean {
  const n = parseFloat((text.match(/\d+(?:\.\d+)?/) || [])[0] || '0');
  return n > 0;
}

function invalidAnswerReason(step: QualifyStep | undefined, text: string): string | null {
  if (!step) return null;
  const t = text.trim();
  if (!t) return 'empty';
  if (isGreetingIntent(t)) return 'greeting';
  if (step.options?.length && !optionMatch(step, t)) return 'option';
  if (/^(height|quantity|length|width)$/.test(step.field) && !hasPositiveNumber(t)) return 'number';
  if (step.field === 'contact') {
    const hasPhone = /0\d[\d\- ]{7,}/.test(t);
    const hasName = /[ก-๙a-zA-Z]{2,}/.test(t.replace(/ครับ|ค่ะ|คะ|เบอร์|โทร/g, ''));
    if (!hasPhone && !hasName) return 'contact';
  }
  if (/^(name|province|site|detail)$/.test(step.field) && t.length < 2) return 'text';
  return null;
}

function clarifyCurrentStep(catLabel: string, step: QualifyStep, reason: string | null): string {
  if (reason === 'greeting') return `สวัสดีค่ะ ตอนนี้กำลังดูข้อมูล${catLabel}ให้ต่อค่ะ\n\n${step.question}`;
  if (reason === 'number') return `ขอเป็นตัวเลขประมาณการหน่อยครับ จะได้คำนวณราคาและจำนวนวัสดุให้ใกล้เคียงที่สุดครับ\n\n${step.question}`;
  if (reason === 'option') return `เพื่อให้ประเมินราคาได้ตรงรุ่น รบกวนเลือกตามตัวเลือกนี้ก่อนนะครับ\n\n${step.question}`;
  if (reason === 'contact') return `รบกวนขอชื่อหรือเบอร์ติดต่อกลับอย่างใดอย่างหนึ่งครับ เพื่อให้ทีมงานยืนยันรายละเอียดต่อได้ครับ\n\n${step.question}`;
  return step.question;
}

/** ข้อความนี้ "น่าจะเป็นคำตอบ" ของคำถามที่กำลังถามอยู่หรือไม่ (ใช้กันการ intercept คำตอบปกติ) */
function looksLikeAnswer(step: QualifyStep | undefined, text: string): boolean {
  if (!step) return true;
  const t = text.trim();
  if (step.options && step.options.length) return step.options.some((o) => t.includes(o) || o.includes(t));
  if (/quantity|length|height|width/.test(step.field)) return /\d/.test(t);
  if (step.field === 'contact') return /\d/.test(t);
  return true; // ช่องข้อความอิสระ (detail/name) รับได้ทุกอย่าง
}

/** แมพคำตอบบางฟิลด์เข้าช่องมาตรฐานของเคส (เพื่อคิดราคา/แสดงผล) */
function applyStandardField(patch: Partial<CaseRow>, field: string, val: string) {
  if (field === 'quantity') {
    const stripped = val.replace(/สูง\s*[\d.]+\s*(?:เมตร|ม\.?|ม)/g, ' ');
    const n = parseFloat((stripped.match(/[\d.]+/) || [])[0] || '0');
    if (n > 0) patch.quantity = n;
    patch.unit = /ม้วน/.test(val) ? 'ม้วน' : (/ชิ้น|อัน|ตัว/.test(val) ? 'ชิ้น' : 'เมตร');
  } else if (field === 'province') {
    patch.province = val;
  } else if (field === 'contact') {
    const ph = (val.match(/0\d[\d\- ]{7,}/) || [])[0];
    if (ph) patch.contact = ph.replace(/\D/g, '');
    const name = val.replace(/0\d[\d\- ]{7,}/, '').replace(/ชื่อ|เบอร์|โทร|ครับ|ค่ะ/g, '').trim();
    if (name) patch.customerName = name;
  } else if (field === 'name') {
    patch.customerName = val;
  }
}

const FIELD_LABEL: Record<string, string> = {
  model: 'รุ่น', type: 'รุ่น', width: 'กว้าง', height: 'สูง', quantity: 'จำนวน', length: 'ความยาว',
  mesh: 'ขนาดช่อง', spec: 'สเปก', install: 'ติดตั้ง', delivery: 'รับสินค้า',
  province: 'จังหวัด/สถานที่', site: 'หน้างาน', detail: 'รายละเอียด', contact: 'ติดต่อ',
};
function summarize(answers: Answers): string {
  return Object.entries(answers).map(([k, v]) => `${FIELD_LABEL[k] || k}: ${v}`).join(' | ');
}

function primeNextQualifyField(id: string) {
  const c = getCase(id)!;
  const cat = categoryByKey(c.category);
  const flow = cat ? getFlow(cat) : [];
  const answers: Answers = JSON.parse(c.answers || '{}');
  const next = nextStep(flow, answers, c.category);
  updateCase(id, { pendingField: next?.field || null, infoComplete: next ? 0 : 1 });
}

function hasMinimumPriceInfo(c: CaseRow): boolean {
  const answers: Answers = JSON.parse(c.answers || '{}');
  if (c.category === 'steelmesh') return !!answers.height && !!answers.quantity;
  if (c.category === 'gate') return !!answers.type && !!answers.width && !!answers.height;
  if (c.category === 'net') return !!answers.type && !!answers.height && !!answers.quantity;
  return false;
}

/** สกัดหลายฟิลด์จากข้อความเดียว (โหมด mock) — ครอบเคสหลัก "รั้วสูง X ยาว Y (Z มิล)" เพื่อไม่ถามซ้ำ */
function mockCollectFields(missing: QualifyStep[], text: string, known: Answers = {}, categoryKey = ''): Record<string, string> {
  const out: Record<string, string> = {};
  const net = categoryKey === 'net' && !/ลวดตาข่าย/.test(known.type || text);
  for (const s of missing) {
    if (s.options && s.options.length) {
      const hit = optionMatch(s, text);
      if (hit) { out[s.field] = hit; continue; }
      if (s.field === 'wire') { const m = text.match(/(\d+(?:\.\d+)?)\s*มิล/); if (m) out[s.field] = `${m[1]} มิล`; }
      else if (s.field === 'install') {
        if (/รวมติดตั้ง|ติดตั้งด้วย|พร้อมติดตั้ง|รวมติด/.test(text)) out[s.field] = 'รวมติดตั้ง';
        else if (/เฉพาะสินค้า|ไม่ติดตั้ง|ไม่เอาติดตั้ง|เอาแค่ของ|ซื้อของ/.test(text)) out[s.field] = 'เฉพาะสินค้า';
      }
      continue;
    }
    if (s.field === 'height') {
      const m = text.match(/(?:สูง|ความสูง|ขนาด)\s*(\d+(?:\.\d+)?)\s*(ซม\.?|เซนติเมตร|เซน|cm|เมตร|ม\.?)?/i);
      if (m) out[s.field] = /ซม|เซน|cm/i.test(m[2] || '') ? `${m[1]} ซม.` : `${m[1]} เมตร`;
      else if (categoryKey === 'steelmesh') {
        const cleaned = text
          .replace(/(?:แนว|พื้นที่|รวม|ยาวรวม|ระยะรวม|ความยาวรวม|ยาว)\s*\d+(?:\.\d+)?\s*(?:เมตร|ม\.?)/gi, ' ')
          .replace(/\d+(?:\.\d+)?\s*(?:เมตร|ม\.?)\s*(?:รวม|ทั้งหมด)/gi, ' ');
        const nums = [...cleaned.matchAll(/(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.?)/gi)].map((x) => Number(x[1])).filter((n) => n > 0);
        const h = nums.find((n) => n <= 5);
        if (h) out[s.field] = `${h} เมตร`;
      }
    } else if (s.field === 'quantity' || s.field === 'length') {
      if (net) {
        if (s.field === 'length') {
          const roll = explicitNetRollLength(text);
          if (roll) out[s.field] = `${roll} เมตร`;
        } else {
          const rollQty = text.match(/(\d+(?:\.\d+)?)\s*ม้วน/);
          if (rollQty) out[s.field] = `${rollQty[1]} ม้วน`;
          else {
            const totalM = netTotalLength(text);
            if (totalM) out[s.field] = `${totalM} เมตร`;
          }
        }
      } else {
        const cleaned = stripHeightMentions(text);
        const m = cleaned.match(/ยาว\s*(\d+(?:\.\d+)?)/) || cleaned.match(/(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.?)/);
        if (m) out[s.field] = /เมตร|ม\./.test(m[0]) ? `${m[1]} เมตร` : m[1];
      }
    }
  }
  return out;
}

function stripHeightMentions(text: string): string {
  return text.replace(/(?:สูง|ความสูง|ขนาด)\s*\d+(?:\.\d+)?\s*(?:ซม\.?|เซนติเมตร|เซน|cm|เมตร|ม\.?)?/gi, ' ');
}

function explicitNetRollLength(text: string): number {
  const t = text.replace(/×/g, 'x');
  const m =
    t.match(/ม้วน\s*(30|50)\s*(?:เมตร|ม\.?)/) ||
    t.match(/(30|50)\s*(?:เมตร|ม\.?)\s*(?:\/|ต่อ)?\s*ม้วน/);
  return m ? Number(m[1]) : 0;
}

function netTotalLength(text: string): number {
  // ตัดความสูงออกก่อน เพื่อไม่ให้ "ขนาด 1.5 เมตร" ถูกอ่านเป็นความยาวพื้นที่
  const cleaned = stripHeightMentions(text);
  const explicit =
    cleaned.match(/(?:แนว|พื้นที่|รวม|ยาวรวม|ระยะรวม|ความยาวรวม|ยาว)\s*(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.?)/) ||
    cleaned.match(/(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.?)\s*(?:รวม|ทั้งหมด)/);
  if (explicit) return Number(explicit[1]) || 0;
  const nums = [...cleaned.matchAll(/(\d+(?:\.\d+)?)\s*(?:เมตร|ม\.?)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!nums.length) return 0;
  // ความยาวพื้นที่มักมากกว่าเลขความสูง/ขนาดม้วน และเป็นเลขสุดท้ายที่ลูกค้าใส่มา
  const large = nums.filter((n) => n > 50);
  return large.length ? large[large.length - 1] : nums[nums.length - 1];
}

function isPriceIntent(text: string): boolean {
  return /ราคา|ทำราคา|คิดราคา|ขอราคา|ตีราคา|เสนอราคา|เท่าไหร่|เท่าไร/.test(text);
}

/** Information Collector: เติมฟิลด์ที่ลูกค้า "ให้มาพร้อมกัน" ในข้อความเดียว (ยังไม่ถูกเก็บ) → ไม่ถามซ้ำ */
async function collectExtraFields(id: string, text: string) {
  const t = (text || '').trim();
  if (t.length < 3) return;
  const c = getCase(id)!;
  const cat = categoryByKey(c.category);
  if (!cat) return;
  const flow = getFlow(cat);
  const answers: Answers = JSON.parse(c.answers || '{}');
  // ข้าม AI call ถ้าข้อความเป็นคำตอบสั้น ๆ ตรงกับ option ของฟิลด์ที่กำลังถามอยู่
  // (เคสกดปุ่ม/ตอบตรง ๆ — ไม่มีข้อมูลฟิลด์อื่นให้สกัด เลยไม่ต้องเสีย call)
  const pending = c.pendingField ? flow.find((s) => s.field === c.pendingField) : undefined;
  if (pending?.options?.length) {
    const matched = pending.options.some((o) => t === o || (t.includes(o) && t.length <= o.length + 4));
    if (matched) return;
  }
  // ถ้าลูกค้ากำลังตอบ field ตัวเลขสั้น ๆ เช่น "2 เมตร" ให้ถือว่าเป็นคำตอบของ field ปัจจุบันเท่านั้น
  // ไม่งั้น collector จะตีความเลขเดียวกันเป็น quantity/length ซ้ำผิด field ได้
  if (pending && /^(height|quantity|length|width)$/.test(pending.field)) {
    const nums = t.match(/\d+(?:\.\d+)?/g) || [];
    if (nums.length <= 1 && t.length <= 20) return;
  }
  // รอบแรก: ถ้า showIf ยังไม่รู้ค่า dependency (เช่น type) ให้เปิดโอกาส collector ดึง dependency ก่อน
  // เพื่อให้ข้อความเดียวอย่าง "รั้วตาข่าย ขนาด 1.5 เมตร 2*4นิ้ว 200เมตร" เก็บ type+สเปกได้ครบในรอบเดียว
  const seedMissing = flow.filter((s) =>
    !answers[s.field] && (!s.showIf || answers[s.showIf.field] === s.showIf.equals || !answers[s.showIf.field]),
  );
  const seed = mockCollectFields(seedMissing, t, answers, cat.key);
  const prospective: Answers = { ...answers };
  for (const s of seedMissing) {
    const raw = seed[s.field];
    if (raw == null || String(raw).trim() === '') continue;
    if (s.options.length && !optionMatch(s, String(raw))) continue;
    prospective[s.field] = normalizeAnswer(s, String(raw));
  }
  // เฉพาะฟิลด์ที่ยังไม่มีค่า และเงื่อนไข showIf ผ่านหลังรวมค่าที่เพิ่งอ่านได้
  const missing = flow.filter((s) =>
    !answers[s.field] && (!s.showIf || prospective[s.showIf.field] === s.showIf.equals),
  );
  if (!missing.length) return;
  // ใช้ parser ในโปรแกรมก่อน เพื่อตัด AI call ที่ไม่จำเป็น เช่น "สูง 2 เมตร"
  // เรียก AI collector เฉพาะข้อความยาวที่มีโอกาสให้หลายฟิลด์พร้อมกันจริง ๆ
  const deterministic = { ...seed, ...mockCollectFields(missing, t, prospective, cat.key) };
  if (
    cat.key === 'net' &&
    (deterministic.type === 'ตาข่าย' || prospective.type === 'ตาข่าย') &&
    !answers.delivery &&
    !deterministic.delivery &&
    (isPriceIntent(t) || deterministic.quantity || prospective.quantity)
  ) {
    deterministic.delivery = 'เก็บเงินปลายทาง';
  }
  const looksMultiField = t.length >= 18 && (
    Object.keys(deterministic).length >= 2
    || /(?:สูง|ยาว|กว้าง|จำนวน|จังหวัด|ติดตั้ง|จัดส่ง|รับเอง|เบอร์|โทร).*(?:สูง|ยาว|กว้าง|จำนวน|จังหวัด|ติดตั้ง|จัดส่ง|รับเอง|เบอร์|โทร)/.test(t)
  );
  const extracted = aiMock() || !looksMultiField || isPriceIntent(t)
    ? deterministic
    : {
      ...await collectFields(
        cat.label,
        missing.map((s) => ({ field: s.field, question: s.question, options: s.options })),
        answers,
        t,
      ),
      ...deterministic,
    };
  const patch: Partial<CaseRow> = {};
  let changed = false;
  for (const s of missing) {
    const raw = extracted[s.field];
    if (raw == null || String(raw).trim() === '') continue;
    if (s.options.length && !optionMatch(s, String(raw))) continue;
    const val = normalizeAnswer(s, String(raw));
    answers[s.field] = val;
    applyStandardField(patch, s.field, val);
    changed = true;
    logEvent(id, 'qualify', `(Collector) ${FIELD_LABEL[s.field] || s.field} = ${val}`, 'ai1');
  }
  if (changed) {
    patch.answers = JSON.stringify(answers);
    updateCase(id, patch);
  }
}

/** ถามคำถามถัดไป หรือถ้าครบแล้วก็สรุป → เข้าสู่ flow ราคา */
async function askNextQualify(id: string, reply: Reply, opts?: FlowRunOptions) {
  const c = getCase(id)!;
  const cat = categoryByKey(c.category);
  const flow = cat ? getFlow(cat) : [];
  const answers: Answers = JSON.parse(c.answers || '{}');
  const next = nextStep(flow, answers, c.category);
  if (next) {
    updateCase(id, { pendingField: next.field, infoComplete: 0 });
    // คำพูดที่แก้ไว้ตอนทดลองคุย → ใช้ตามนั้นเป๊ะ · ไม่งั้น live ให้ AI เรียบเรียง (mock = ข้อความเดิม)
    const override = getPhrasing(c.category, next.field);
    const q = override || await naturalize(next.question);
    await reply(q, next.options.length ? next.options : undefined);
  } else {
    await completeQualify(id, reply, opts);
  }
}

/** บันทึกคำตอบของคำถามที่ค้างอยู่ แล้วถามข้อถัดไป */
async function recordAndAskQualify(id: string, text: string, reply: Reply, opts?: FlowRunOptions) {
  const c = getCase(id)!;
  const cat = categoryByKey(c.category);
  const flow = cat ? getFlow(cat) : [];
  const answers: Answers = JSON.parse(c.answers || '{}');
  let suppressNextAsk = false;
  if (!c.pendingField && isPriceIntent(text) && hasMinimumPriceInfo(c)) {
    await completeQualify(id, reply, opts);
    return;
  }
  if (!c.pendingField && shouldUseAdvisor(text)) {
    const answered = await answerFromKnowledge(c, text, reply);
    if (answered) {
      primeNextQualifyField(id);
      return;
    }
  }
  if (c.pendingField) {
    const step = flow.find((s) => s.field === c.pendingField);
    if (c.category === 'net' && step?.field !== 'type') {
      const typeStep = flow.find((s) => s.field === 'type');
      const switchedType = typeStep ? optionMatch(typeStep, text) : null;
      if (switchedType && switchedType !== answers.type) {
        answers.type = switchedType;
        updateCase(id, { answers: JSON.stringify(answers) });
        logEvent(id, 'qualify', `เปลี่ยนรุ่นรั้วตาข่าย = ${switchedType}`, 'customer');
      }
    }
    if (step && shouldSkipStep(c.category, step, answers)) {
      updateCase(id, { answers: JSON.stringify(answers), pendingField: null, infoComplete: 0 });
      await askNextQualify(id, reply, opts);
      logEvent(id, 'qualify', `ข้ามคำถาม ${step.field} เพราะไม่ตรงรุ่นที่เลือก`, 'program');
      return;
    }
    if (step && isGreetingIntent(text)) {
      await reply(clarifyCurrentStep(cat?.label || 'สินค้าที่สนใจ', step, 'greeting'), step.options.length ? step.options : undefined);
      logEvent(id, 'qualify_guard', `ไม่บันทึก greeting เป็นคำตอบของ ${step.field}: "${text.slice(0, 60)}"`, 'program');
      return;
    }
    if (step && isQuestion(text) && !shouldUseAdvisor(text) && !looksLikeAnswer(step, text)) {
      await reply(`${OUT_OF_SCOPE_REPLY}\n\n${step.question}`, step.options.length ? step.options : undefined);
      logEvent(id, 'boundary', `คำถามนอกบริบทระหว่าง qualify ไม่ส่งเข้า AI: "${text.slice(0, 80)}"`, 'program');
      return;
    }
    if (!isQuestion(text) && isBroadProductInterest(text) && shouldUseAdvisor(text)) {
      const answered = await answerFromKnowledge(c, text, reply);
      if (!answered) {
        recordUnanswered(text, c.id, c.lineUserId, c.category);
        logEvent(c.id, 'learning', `❓ สนใจสินค้าแต่ advisor ยังตอบไม่ได้ → เก็บไว้สอน: "${text.slice(0, 80)}"`, 'ai1');
        if (step) {
          const prompt = getPhrasing(c.category, step.field) || step.question;
          await reply(prompt, step.options.length ? step.options : undefined);
        } else {
          await askNextQualify(id, reply, opts);
        }
      }
      return;
    }
    if (step?.field === 'mesh' && isNetMeshSizeQuestion(text)) {
      await reply(netMeshSizeAnswer(true), step.options.length ? step.options : undefined);
      logEvent(id, 'qa', `ตอบตัวเลือกขนาดช่องระหว่างรอ mesh: "${text.slice(0, 80)}"`, 'program');
      return;
    }
    // ลูกค้า "ถามคำถาม" แทนการตอบช่องนี้ → ตอบจากฐานความรู้ถ้ามีคำตอบ แล้วถามคำถามเดิมต่อ
    // (ระหว่าง flow ไม่โพสต์ข้อความ "ขอตรวจสอบ/แจ้งกลับ" กลางคัน — กันรู้สึกหลุด flow; ตอบไม่ได้ก็เก็บไว้สอนเงียบ ๆ)
    if (isQuestion(text)) {
      const answered = await answerFromKnowledge(c, text, reply);
      if (!looksLikeAnswer(step, text)) {
        if (!answered) {
          recordUnanswered(text, c.id, c.lineUserId, c.category);
          logEvent(c.id, 'learning', `❓ ถามแทรกระหว่าง qualify (ตอบไม่ได้) → เก็บไว้สอน: "${text.slice(0, 80)}"`, 'ai1');
        }
        await askNextQualify(id, reply, opts);
        return;
      }
      if (!answered) {
        recordUnanswered(text, c.id, c.lineUserId, c.category);
        logEvent(c.id, 'learning', `❓ คำถามมีคำตอบตรง option แต่ advisor ยังตอบไม่ได้ → เก็บไว้สอน: "${text.slice(0, 80)}"`, 'ai1');
      } else {
        suppressNextAsk = true;
      }
    }
    const invalid = invalidAnswerReason(step, text);
    if (step && invalid) {
      await reply(clarifyCurrentStep(cat?.label || 'สินค้าที่สนใจ', step, invalid), step.options.length ? step.options : undefined);
      logEvent(id, 'qualify_guard', `ไม่บันทึกคำตอบที่ไม่ผ่าน validation ของ ${step.field} (${invalid}): "${text.slice(0, 80)}"`, 'program');
      return;
    }
    const val = step ? normalizeAnswer(step, text) : text.trim();
    answers[c.pendingField] = val;
    const patch: Partial<CaseRow> = { answers: JSON.stringify(answers) };
    applyStandardField(patch, c.pendingField, val);
    updateCase(id, patch);
    logEvent(id, 'qualify', `${FIELD_LABEL[c.pendingField] || c.pendingField} = ${val}`, 'customer');
  }
  // Information Collector: ลูกค้าอาจให้ฟิลด์อื่นมาในข้อความเดียวกัน (เช่น "สูง 1.5 ยาว 100") → เติมเลย ไม่ถามซ้ำ
  await collectExtraFields(id, text);
  if (suppressNextAsk) {
    const latest = getCase(id)!;
    const latestAnswers: Answers = JSON.parse(latest.answers || '{}');
    const next = nextStep(flow, latestAnswers, latest.category);
    updateCase(id, { pendingField: next?.field || null, infoComplete: next ? 0 : 1 });
    return;
  }
  await askNextQualify(id, reply, opts);
}

const metersFrom = (s: string): number => {
  const m = (s || '').match(/(\d+(?:\.\d+)?)\s*เมตร/);
  return m ? parseFloat(m[1]) : 0;
};

/** ใบเสนอราคาเปรียบเทียบหลายตัวเลือก (เช่น ลวด 4/6 มิล) — ข้อความ + เอกสาร MD แบบ deterministic */
function comparisonQuote(c: CaseRow, price: PriceResult, quoteNo: string): { md: string; line: string } {
  const baht = (n: number) => Math.round(n).toLocaleString('th-TH');
  const opts = price.options || [];
  const head = price.match ? `รั้วตะแกรงเหล็ก แผง ${price.match.panel}` : (c.productQuery || 'รั้วตะแกรงเหล็ก');

  const lineBlocks = opts.map((o, i) => {
    const p = o.price;
    const g = p.grandTotal ?? p.total;
    const detail = p.match ? `แผง ${p.match.panelQty} · เสา ${p.match.post} ${p.match.postQty} ต้น` : '';
    return `🔹 ตัวเลือกที่ ${i + 1} — ${o.label}\n${detail ? '   ' + detail + '\n' : ''}   💰 รวม ${baht(g)} บาท`;
  }).join('\n\n');
  const line = `📄 สรุปราคาเบื้องต้น ${quoteNo}\n${head}\n\n${lineBlocks}\n\nลูกค้าสนใจตัวเลือกไหน แจ้งผมได้เลยครับ หรือถ้าต้องการปรับความยาว/สเปก ผมคำนวณใหม่ให้ได้ครับ`;

  const mdBlocks = opts.map((o, i) => {
    const p = o.price;
    const g = p.grandTotal ?? p.total;
    const rows = p.lines.map((l) => `| ${l.item} | ${l.qty} ${l.unit} | ${baht(l.unitCost)} | ${baht(l.lineCost)} |`).join('\n');
    return `## ตัวเลือกที่ ${i + 1} — ${o.label}\n\n| รายการ | จำนวน | ราคา/หน่วย | รวม |\n| :-- | :-- | --: | --: |\n${rows}\n\n**รวม ${baht(g)} บาท**`;
  }).join('\n\n');
  const md = `# ใบเสนอราคา ${quoteNo}\nลูกค้า: ${c.customerName || '-'} ${c.contact ? '(' + c.contact + ')' : ''}\nรายการ: ${head}\n\n${mdBlocks}\n\n_ราคายังไม่รวม VAT · ยืนราคา/เงื่อนไขตามที่ทีมงานยืนยัน_`;
  return { md, line };
}

/** ข้อมูลครบ → สรุป → ระบุสินค้า → ให้คะแนน → เข้า flow ราคา */
async function completeQualify(id: string, reply: Reply, opts?: FlowRunOptions) {
  const c = getCase(id)!;
  const cat = categoryByKey(c.category);
  const answers: Answers = JSON.parse(c.answers || '{}');
  const productQuery = `${cat?.label || ''} ${answers.type || answers.model || ''} ${answers.height ? 'สูง ' + answers.height : ''} ${answers.mesh || answers.spec || ''} ${answers.detail || ''}`
    .replace(/\s+/g, ' ').trim();

  // ถ้าตอบจำนวนเป็น "ม้วน" และรู้ความยาวต่อม้วน (จากฟิลด์ length หรือในสเปก) → คิดเป็นเมตรรวม
  const rolls = c.quantity;
  const rollLen = parseFloat(answers.length || '') || metersFrom(answers.spec || '');
  const qtyPatch: Partial<CaseRow> = c.category !== 'net' && rollLen > 0 && rolls > 0
    ? { quantity: Math.round(rolls * rollLen * 100) / 100, unit: 'เมตร' }
    : {};

  updateCase(id, { pendingField: null, infoComplete: 1, productQuery, notes: summarize(answers), ...qtyPatch });

  const cc = getCase(id)!;
  const ident = await identifyProduct(cc, cc.category);
  updateCase(id, { productCode: ident.product_code, matchConfidence: ident.match_confidence });
  logEvent(id, 'identify', `${ident.product_code ?? 'ระบุไม่ได้'} (conf ${ident.match_confidence}) — ${ident.reason}`, 'ai1');
  logEvent(id, 'qualify', 'สรุปข้อมูลครบ → ' + summarize(answers), 'program');
  setStatus(id, 'scoring', 'ข้อมูลครบ (QUALIFY flow) เริ่มประเมิน', 'program');
  await advance(id, opts, reply);
}

/** เดินงานตามสถานะจนกว่าจะถึงจุดที่ต้องรอคน หรือส่งเสร็จ */
export async function advance(id: string, opts?: FlowRunOptions, reply?: Reply): Promise<CaseRow> {
  for (let i = 0; i < 12; i++) {
    const c = getCase(id);
    if (!c) break;
    switch (c.status) {
      case 'scoring': {
        // Lead scoring เป็น metric ภายใน ไม่ต้องเสร็จก่อนคิดราคา → ยิงเบื้องหลัง (ตัดออกจากเวลารอของลูกค้า)
        setStatus(id, 'product_gate', '', 'program');
        void scoreLead(c)
          .then((lead) => {
            updateCase(id, { leadScore: lead.score, leadTier: lead.tier, leadReason: lead.reason });
            logEvent(id, 'lead', `${lead.score} (${lead.tier}) — ${lead.reason}`, 'ai1');
          })
          .catch((e) => logEvent(id, 'lead', `scoreLead เบื้องหลังล้มเหลว: ${(e as Error).message}`, 'ai1'));
        break;
      }
      case 'product_gate': {
        // ประตู / รั้วตะแกรงเหล็ก / รั้วตาข่าย: คิดราคาอัตโนมัติจากตาราง/สูตร (ไม่ต้องรอ catalog product gate)
        if (c.category === 'gate' || c.category === 'steelmesh' || c.category === 'net') {
          const label = c.category === 'gate' ? 'ประตู' : (c.category === 'steelmesh' ? 'รั้วตะแกรงเหล็ก' : 'รั้วตาข่าย');
          setStatus(id, 'pricing', `${label} → คิดราคาอัตโนมัติ`, 'program');
          break;
        }
        const gate = productGate(c.productCode, c.matchConfidence);
        if (gate.decision === 'review') {
          setStatus(id, 'await_price_review', gate.reason, 'program');
          return getCase(id)!;
        }
        setStatus(id, 'pricing', `สินค้าอยู่ในรายการอนุมัติ: ${gate.product.code}`, 'program');
        break;
      }
      case 'pricing': {
        try {
          const answers = JSON.parse(c.answers || '{}');
          // รั้วตาข่าย: คิดราคาเป็น "ม้วน" จาก HJ price list ตามรุ่น/ความสูง/ความยาวม้วน/ช่อง
          if (c.category === 'net') {
            const price = priceNetRoll(answers);
            const grand = price.grandTotal ?? price.total;
            updateCase(id, { productCode: price.productCode, bomJson: JSON.stringify(price), total: grand });
            logEvent(id, 'pricing', `Price Checker [ตาข่าย]: ${price.productName} × ${price.orderQty} ${price.orderUnit} = ${grand} บาท`, 'program');
            setStatus(id, 'price_qc', '', 'program');
            break;
          }
          // ประตู / รั้วตะแกรงเหล็ก: คิดราคาเฉพาะทาง
          if (c.category === 'gate' || c.category === 'steelmesh') {
            // รั้วตะแกรงเหล็ก: ลูกค้าไม่ระบุลวด → เสนอ V Shape ลวด 6 มิลก่อน
            // ตัวเลือก 4 มิลจะเสนอภายหลังเมื่อถามว่า "มีถูกกว่านี้ไหม"
            const price = c.category === 'gate' ? priceDoor(answers) : priceSteelmeshOptions(answers);
            const cc = checkerConfig(c.category);
            const roundGrand = (p: PriceResult) => {
              if (cc.roundTo && cc.roundTo >= 1) p.grandTotal = Math.round((p.grandTotal ?? p.total) / cc.roundTo) * cc.roundTo;
            };
            roundGrand(price);
            price.options?.forEach((o) => roundGrand(o.price));
            const grand = price.grandTotal ?? price.total;
            if (price.match) logEvent(id, 'matching', `BOM Matching: แผง ${price.match.panel} · ลวด ${price.match.wireSize} · เสา ${price.match.post} · ${price.match.panelQty} แผง/${price.match.postQty} เสา`, 'program');
            updateCase(id, { bomJson: JSON.stringify(price), total: grand });
            const label = c.category === 'gate' ? 'ประตู' : 'รั้วตะแกรงเหล็ก';
            logEvent(id, 'pricing', price.comparison
              ? `Price Checker [${label}]: เทียบ ${price.options!.map((o) => `${o.label} = ${o.price.grandTotal ?? o.price.total} บาท`).join(' · ')}`
              : `Price Checker [${label}]: ${price.productName} = ${grand} บาท`, 'program');
            setStatus(id, 'price_qc', '', 'program');
            break;
          }
          // EVALUATION: ต้องแตก BOM หรือใช้ราคามาตรฐาน?
          const ev = await evaluateBom(c);
          logEvent(id, 'evaluation', ev.needsBom ? `→ ต้องแตก BOM: ${ev.reason}` : `→ สินค้ามาตรฐาน: ${ev.reason}`, 'ai1');
          const product = findProduct(c.productCode);
          const useStandard = !ev.needsBom && !!product?.standardPrice;
          // BOM PROCESS หรือ ราคามาตรฐาน → PRICE CHECKER (บวกค่าจัดส่ง)
          const base = useStandard ? priceStandard(c.productCode!, c.quantity) : priceProduct(c.productCode!, c.quantity);
          const price = applyDelivery(base, answers.delivery || '');
          // Price Checker: กฎปิดราคาต่อหมวด (เช่น ปัดเศษ) จากไฟล์ที่อัปโหลด
          const cc = checkerConfig(c.category);
          if (cc.roundTo && cc.roundTo >= 1) {
            const g = price.grandTotal ?? price.total;
            price.grandTotal = Math.round(g / cc.roundTo) * cc.roundTo;
          }
          const grand = price.grandTotal ?? price.total;
          updateCase(id, { bomJson: JSON.stringify(price), total: grand });
          logEvent(id, 'pricing', `Price Checker [${c.category}]: ${useStandard ? 'ราคามาตรฐาน' : 'แตก BOM'} → สินค้า ${price.total} + ${price.deliveryMethod} (${price.codSurcharge || 0})${cc.roundTo ? ' · ปัดเศษ' : ''} = ${grand} บาท`, 'program');
          setStatus(id, 'price_qc', '', 'program');
        } catch (e) {
          setStatus(id, 'await_price_review', `คิดราคาอัตโนมัติไม่ได้: ${(e as Error).message}`, 'program');
          if (reply) await reply(priceHoldMessage(getCase(id)!));
          return getCase(id)!;
        }
        break;
      }
      case 'price_qc': {
        const price = JSON.parse(c.bomJson!) as PriceResult;
        const qc = await priceQc(price, c.category);
        updateCase(id, { qcPass: qc.pass ? 1 : 0, qcIssues: JSON.stringify(qc.issues) });
        logEvent(id, 'price_qc', qc.pass ? 'Price QC Agent: ราคาผ่าน ✓' : `Price QC Agent: ราคาไม่ผ่าน (${qc.severity}) — ${qc.issues.join('; ')}`, 'ai2');
        if (!qc.pass) {
          setStatus(id, 'await_qc_fix', qc.issues.join('; '), 'program');
          if (reply) await reply(priceHoldMessage(getCase(id)!));
          return getCase(id)!;
        }
        setStatus(id, 'drafting', '', 'program');
        break;
      }
      case 'drafting': {
        // Quotation Generator — สร้างใบเสนอราคาจากราคาที่ผ่าน Price QC แล้ว
        const price = JSON.parse(c.bomJson!) as PriceResult;
        const grand = price.grandTotal ?? price.total;
        const quoteNo = 'QT-' + uid('').slice(0, 6).toUpperCase();
        // ใบเสนอราคาเปรียบเทียบหลายตัวเลือก (เช่น ลวด 4/6 มิล) — สร้างข้อความเองแบบ deterministic (กัน AI กุยอด)
        if (price.comparison && price.options?.length) {
          const { md, line } = comparisonQuote(c, price, quoteNo);
          const installJob = isInstallJob(c, price);
          const overThreshold = grand > env.threshold;
          const needsApproval = overThreshold || installJob ? 1 : 0;
          const approvalReason = installJob ? 'งานติดตั้ง — ต้องอนุมัติทุกครั้ง' : `ยอด ${grand} เกินเกณฑ์ ${env.threshold}`;
          updateCase(id, { quoteNo, quoteMd: md, lineMessage: line, total: grand, needsApproval });
          logEvent(id, 'quote', `Quotation Generator: ใบเสนอราคาเทียบ ${quoteNo} (${price.options.length} ตัวเลือก) (ต้องอนุมัติ: ${needsApproval ? 'ใช่ — ' + approvalReason : 'ไม่'})`, 'ai1');
          if (needsApproval) {
            setStatus(id, 'await_approval', approvalReason, 'program');
            if (reply) await reply(priceHoldMessage(getCase(id)!));
            return getCase(id)!;
          }
          setStatus(id, 'sending', '', 'program');
          break;
        }
        const q = await draftQuotation(c, price, quoteNo);
        // กันเอกสารกุยอด: บังคับให้ยอดตรงกับราคาที่คำนวณ/ผ่าน QC
        const finalTotal = Math.abs((q.total ?? grand) - grand) > 0.5 ? grand : (q.total ?? grand);
        const installJob = isInstallJob(c, price);
        const overThreshold = finalTotal > env.threshold;
        const needsApproval = overThreshold || installJob ? 1 : 0;
        const approvalReason = installJob ? 'งานติดตั้ง — ต้องอนุมัติทุกครั้ง' : `ยอด ${finalTotal} เกินเกณฑ์ ${env.threshold}`;
        updateCase(id, { quoteNo, quoteMd: q.full_quotation_md, lineMessage: q.line_message, total: finalTotal, needsApproval });
        logEvent(id, 'quote', `Quotation Generator: ออกใบเสนอราคา ${quoteNo} ยอด ${finalTotal} (ต้องอนุมัติ: ${needsApproval ? 'ใช่ — ' + approvalReason : 'ไม่'})`, 'ai1');
        if (needsApproval) {
          setStatus(id, 'await_approval', approvalReason, 'program');
          if (reply) await reply(priceHoldMessage(getCase(id)!));
          return getCase(id)!;
        }
        setStatus(id, 'sending', '', 'program');
        break;
      }
      case 'sending': {
        if (reply) {
          await reply(c.lineMessage || 'ใบเสนอราคาพร้อมแล้วครับ');
        } else {
          if (!opts?.suppressDelivery) await linePush(c.lineUserId, c.lineMessage || 'ใบเสนอราคาพร้อมแล้วครับ');
          addMessage(id, 'ai1', c.lineMessage || '');
        }
        // จดเวลาที่ส่งใบเสนอราคา → ใช้ตั้งเวลาติดตามอัตโนมัติ 3 วัน (ครั้งเดียว)
        updateCase(id, { quoteSentAt: now() });
        logEvent(id, 'sent', 'ส่งใบเสนอราคาให้ลูกค้าทาง LINE', 'program');
        // ถามชื่อ-เบอร์ "หลังเสนอราคา" (ไม่รีบ) เฉพาะเมื่อยังไม่มีข้อมูลติดต่อ
        if (!c.contact) {
          const ask = 'หากต้องการให้ทีมงานยืนยันสต็อก/จัดส่ง หรือปรับสเปกเพิ่มเติม รบกวนฝากชื่อและเบอร์ติดต่อกลับไว้ได้เลยครับ';
          if (!opts?.suppressDelivery) await linePush(c.lineUserId, ask);
          addMessage(id, 'ai1', ask);
          setStatus(id, 'await_contact', 'เสนอราคาแล้ว รอลูกค้าให้ชื่อ-เบอร์', 'program');
          return getCase(id)!;
        }
        setStatus(id, 'sent', '', 'program');
        return getCase(id)!;
      }
      default:
        return c; // intake / await_* / sent / rejected — รอเหตุการณ์ภายนอก
    }
  }
  return getCase(id)!;
}

// ───────── การตัดสินใจโดยคน (human handoff actions) ─────────
export type HumanAction =
  | { type: 'approve_pricing' }                         // await_price_review → คิดราคาต่อ
  | { type: 'manual_quote'; total: number; note?: string } // await_price_review → ใส่ราคาเอง
  | { type: 'approve_send' }                            // await_approval → ส่ง
  | { type: 'override_send' }                           // await_qc_fix → ยืนยันส่ง
  | { type: 'send_back_fix' }                           // await_qc_fix → ร่างใหม่
  | { type: 'reject'; note?: string };                 // ปิดเคส

export async function humanAction(id: string, action: HumanAction, who = 'human') {
  const c = getCase(id);
  if (!c) throw new Error('ไม่พบเคส');

  switch (action.type) {
    case 'approve_pricing':
      logEvent(id, 'human', 'อนุมัติให้คิดราคาต่อ', who);
      setStatus(id, 'pricing', 'คนอนุมัติให้เข้าสู่การคิดราคา', who);
      return advance(id);

    case 'manual_quote': {
      const total = Number(action.total);
      const beforeVat = Math.round((total / 1.07) * 100) / 100;
      const vat = Math.round((total - beforeVat) * 100) / 100;
      const synthetic: PriceResult = {
        productCode: c.productCode || 'MANUAL', productName: c.productQuery || 'งานประเมินราคา',
        orderQty: c.quantity, orderUnit: c.unit, lines: [],
        materialCost: 0, laborCost: 0, totalCost: beforeVat, marginPct: 0,
        beforeVat, vatPct: 7, vat, total,
      };
      const quoteNo = 'QT-' + uid('').slice(0, 6).toUpperCase();
      const baht = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 2 });
      const md = `# ใบเสนอราคา ${quoteNo} (ประเมินโดยทีมงาน)\nลูกค้า: ${c.customerName} (${c.contact})\nรายการ: ${c.productQuery}\nจำนวน: ${c.quantity} ${c.unit}\n**ยอดสุทธิ: ${baht(total)} บาท** (รวม VAT)\n${action.note ? 'หมายเหตุ: ' + action.note : ''}`;
      const line = `📄 ใบเสนอราคา ${quoteNo}\n${c.productQuery}\n💰 ยอดสุทธิ ${baht(total)} บาท\nสอบถาม/ยืนยันสั่งซื้อได้เลยนะครับ 🙏`;
      const needsApproval = total > env.threshold ? 1 : 0;
      updateCase(id, { bomJson: JSON.stringify(synthetic), quoteNo, quoteMd: md, lineMessage: line, total, needsApproval });
      logEvent(id, 'human', `ใส่ราคาเอง ${total} บาท`, who);
      setStatus(id, 'price_qc', 'ราคาประเมินโดยคน เข้าตรวจ Price QC', who);
      return advance(id);
    }

    case 'approve_send':
      logEvent(id, 'human', 'อนุมัติใบเสนอราคา', who);
      setStatus(id, 'sending', 'คนอนุมัติให้ส่ง', who);
      return advance(id);

    case 'override_send':
      logEvent(id, 'human', 'ยอมรับราคา (ข้ามผล Price QC) → สร้างใบเสนอราคา', who);
      setStatus(id, 'drafting', '', who);
      return advance(id);

    case 'send_back_fix':
      logEvent(id, 'human', 'ส่งกลับให้คิดราคาใหม่', who);
      setStatus(id, 'pricing', '', who);
      return advance(id);

    case 'reject':
      logEvent(id, 'human', `ปฏิเสธ/ปิดเคส ${action.note ? '- ' + action.note : ''}`, who);
      setStatus(id, 'rejected', action.note || '', who);
      return getCase(id)!;
  }
}
