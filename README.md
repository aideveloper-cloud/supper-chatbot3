# 🤖 LINE Super Chatbot — ระบบขายอัตโนมัติ + ใบเสนอราคา

แชทบอท LINE ที่ทำงานตาม flow: ลูกค้าทัก → AI-1 ถามตอบ/เก็บข้อมูล/ระบุสินค้า → เปิดเคสใน CRM +
ให้คะแนน lead → โปรแกรมเช็ครายการอนุมัติ → แตก BOM คิดราคา → AI-1 ร่างใบเสนอราคา →
เช็คยอด (≤ เกณฑ์?) → AI-2 ตรวจ → ส่ง LINE / ส่งให้คนอนุมัติ

## ▶️ เริ่มใช้งาน
```
cd ~/Downloads/super-chatbot
npm install
npm run dev         # เปิด http://localhost:3400/admin
```
ครั้งแรกรันได้เลยแบบ **mock mode** (ไม่ต้องมี key) — ใช้ช่อง "จำลองลูกค้า" ในหน้าแอดมินทดสอบ flow

## 🔌 ต่อของจริง
แก้ไฟล์ `.env.local` แล้วรีสตาร์ท:
- `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET` — จาก LINE Developers Console (Messaging API)
- `ANTHROPIC_API_KEY` — สำหรับ AI-1/AI-2
- ตั้ง Webhook URL ใน LINE Console เป็น `https://<โดเมน>/api/line/webhook`
  (ตอน dev ใช้ ngrok/cloudflared ชี้มาที่พอร์ต 3400)

> ระบบสลับ mock/live อัตโนมัติ: ถ้ามี key = live, ไม่มี = mock (badge บอกที่มุมขวาบน)

## 🧠 กฎอยู่ในไฟล์ .md (แก้ได้)
`rules/` คือสมองแบบ rule-based ของแต่ละขั้น:
- `ai1-conversation.md` · `ai1-product-identify.md` · `ai1-lead-scoring.md` · `ai1-quotation.md`
- `ai2-qc-check.md` · `bom-rules.md` · `approval-policy.md`

ข้อมูลสินค้า/ราคา/BOM: `data/approved-products.json` (**แก้เป็นของจริงก่อนใช้งานจริง**)

## 🗺️ โครงสร้าง
- `src/lib/flow/engine.ts` — state machine เดินงานตาม flow
- `src/lib/flow/approved.ts` — เช็ครายการอนุมัติ · `bom.ts` — คิดราคา (โปรแกรมล้วน)
- `src/lib/ai/ai1.ts` · `ai2.ts` — เรียก Claude (มี mock)
- `src/lib/line.ts` — LINE Messaging API (มี mock) · `claude.ts` — ตัวเรียก API
- `src/app/api/line/webhook` — รับข้อความ LINE · `api/sim` — จำลองลูกค้า
- `src/app/admin` — หน้าแอดมิน (คิว/เคส + ปุ่มอนุมัติ/ประเมินราคา)

## ⚠️ หมายเหตุ
ราคา/ต้นทุน/BOM ใน `data/approved-products.json` เป็น **ตัวอย่าง** ต้องแก้เป็นของจริงก่อนเสนอราคาลูกค้าจริง
# supper-chatbot3
