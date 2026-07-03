# LINE Super Chatbot — คู่มือสำหรับ Claude Code

Next.js 14 (App Router) + better-sqlite3 + Claude API + LINE Messaging API · พอร์ต **3400**

## flow ของระบบ (อย่าแก้ลำดับโดยไม่ได้ตั้งใจ)
```
LINE ลูกค้า → [intake 3 จังหวะ]
   HOOK   จับ intent + ทักทาย (ไม่ถามข้อมูล) → แสดงปุ่มเลือกหมวด
   CHOICE เลือกหมวด (map กับ catalog) — "อื่นๆ"/PEB → รอประเมินราคา
   QUALIFY เก็บฟิลด์บังคับ — ไม่ครบ → info_incomplete (รอลูกค้า)
  → CRM เปิดเคส → [AI-1] ให้คะแนน lead
  → [โปรแกรม] สินค้าอยู่ในรายการอนุมัติ?  ไม่/ก้ำกึ่ง → รอประเมินราคา(คน) → วนกลับ
  → [โปรแกรม] แตก BOM → คิดราคา
  → [AI-1] ร่างใบเสนอราคา
  → [โปรแกรม] ยอด ≤ เกณฑ์? ใช่ → [AI-2] ตรวจ → ผ่าน→ส่ง / ไม่ผ่าน→คน
                            ไม่ → [AI-2] ตรวจ → ผ่าน→รออนุมัติ(คน)→ส่ง
```
state machine อยู่ที่ `src/lib/flow/engine.ts`:
- `onCustomerMessage` = ขั้น intake (HOOK→CHOICE→QUALIFY) ใช้ `case.intakeStage`
- `advance` = flow ราคา/ตรวจ/ส่ง · `humanAction` = การตัดสินใจของคน
สถานะทั้งหมดอยู่ใน `rules/approval-policy.md` และ type `CaseStatus`/`IntakeStage` ใน `src/lib/types.ts`
กฎ intake: `rules/ai1-hook.md`, `ai1-choice.md`, `ai1-qualify.md` · หมวดสินค้า: `data/approved-products.json` → `categories`

## QUALIFY flow (ชุดคำถามต่อหมวด — แก้ผ่าน UI)
- ขั้น QUALIFY เป็น **rule-based stepper** (ไม่ใช้ AI) เดินถามทีละข้อตาม `category.qualifyFlow`
- กำหนดใน `src/lib/categories-store.ts`: `getFlow()` (ใช้ค่าที่ตั้งเอง ไม่งั้น `defaultQualifyFlow()`), `setQualify()`
- engine: `askNextQualify`/`recordAndAskQualify`/`completeQualify` + `nextStep` (ข้ามตาม `showIf`) + `normalizeAnswer` (จับปุ่มแบบตรงเป๊ะก่อน) + `applyStandardField` (map quantity/province/contact/name เข้าช่องมาตรฐาน)
- เก็บคำตอบใน `case.answers` (JSON) + `case.pendingField` · สรุปลง `case.notes`
- แต่ละ step = `{ field, question, options[], required, showIf?{field,equals} }` · options → ปุ่ม quick reply
- จัดการผ่าน API `src/app/api/qualify/route.ts` + หน้า `/admin/qualify`

## หมวดสินค้า CHOICE (แก้ผ่าน UI)
- เก็บใน `data/categories.json` (seed ครั้งแรกจาก `data/approved-products.json` → `categories`)
- จัดการผ่าน `src/lib/categories-store.ts` + API `src/app/api/categories/route.ts` + หน้า `/admin/categories`
- แต่ละหมวด = `{ key, label, keywords[], productCodes[] }` · ลูกค้าพิมพ์ keyword ใด → จับเข้าหมวดแม่ (`matchCategory` ใน approved.ts)
- หมวดที่ priceable = `isPriceableCategory()` (มี productCode สถานะ approved) · หมวดไม่ผูกสินค้า (เช่น ประตู) → `await_price_review`
- `approved.ts` → `categories()/categoryByKey()/matchCategory()/categoryLabels()` อ่านจาก store

## คลังข้อความ HOOK (แก้ผ่าน UI)
- เก็บใน `data/hooks.json` (seed ครั้งแรกจากตัวอย่างใน `rules/ai1-hook.md`)
- จัดการผ่าน `src/lib/hooks-store.ts` + API `src/app/api/hooks/route.ts` + หน้า `/admin/hooks`
- ทั้ง mock (`mockHook`) และ live (`hook` ใส่เป็น few-shot) อ่านจาก `getHooks()` → แก้แล้วมีผลทันที
- ไฟล์กฎใน `rules/` อ่านสดทุกครั้ง (ไม่ cache) — แก้แล้วไม่ต้องรีสตาร์ท

## หลักการออกแบบ
- **AI ไม่คิดเลขราคา** — โปรแกรม (`bom.ts`) คิดตาม `rules/bom-rules.md` เท่านั้น AI แค่เรียบเรียง
- **กฎอยู่ในไฟล์ .md** ใน `rules/` โหลดผ่าน `src/lib/rules.ts` เป็น system prompt
- **mock mode**: ไม่มี `ANTHROPIC_API_KEY` → AI ใช้ logic จำลอง; ไม่มี LINE token → ไม่ยิงจริง
  (ดู `src/lib/env.ts` → `aiMock()`, `lineMock()`) ทำให้ทดสอบ flow ได้โดยไม่ต้องมี key
- **ทุกการเปลี่ยนสถานะบันทึก event** (ตาราง events) เพื่อตรวจย้อนหลังในไทม์ไลน์แอดมิน

## ข้อมูล
- `data/approved-products.json` — แคตตาล็อก + BOM + ราคา (ตอนนี้เป็น **ตัวอย่าง**)
- `data/chatbot.db` — SQLite (cases/messages/events) สร้างอัตโนมัติ

## ทดสอบเร็ว
`npm run dev` → http://localhost:3400/admin → ใช้กล่อง "จำลองลูกค้า" หรือ
`POST /api/sim {userId, text}` ยิงข้อความเข้ามาเดิน flow

## กฎ
- Thai-first ทุกข้อความที่ถึงลูกค้า
- ห้าม hardcode เกณฑ์อนุมัติ — อ่านจาก `env.threshold`
- อย่าให้ AI แต่งราคา/ส่วนลด — ต้องผ่าน BOM engine และ AI-2 QC
