# K Garden LINE Agent / OpenClaw Update

อัปเดตล่าสุด: 2026-06-23

เอกสารนี้สรุปสถานะงานเชื่อม LINE webhook + Cloudflare Tunnel + OpenClaw Agent และการปรับบอทให้ตอบฉลาดขึ้นโดยใช้ข้อมูลจากโปรเจ็คเท่านั้น

## สถานะปัจจุบัน

- LINE webhook ใช้งานผ่าน Cloudflare Tunnel ที่ `https://mac.kgarden.co.th/api/line/webhook`
- Public webhook ตรวจแล้วตอบ `200` ด้วย payload `{"ok":true,"service":"line-webhook"}`
- LINE quick reply/buttons ถูกปิดแล้ว บอทจะไม่ส่งปุ่มใน LINE
- OpenClaw มี Agent หลักและ Agent เพิ่มเติมใน workspace เดียวกัน
- บอทถูกปรับให้ใช้ข้อมูลจากโปรเจ็คเท่านั้น ห้ามดึงความรู้ภายนอกมาเติมเอง
- Next.js container ถูก rebuild/recreate แล้ว และ OpenClaw ถูก restart แล้ว

## สิ่งที่ทำไปแล้ว

### 1. Cloudflare Tunnel / Webhook

- ตั้ง webhook endpoint เป็น `/api/line/webhook`
- แก้ Docker runtime ให้ Next.js bind ที่ `0.0.0.0` ผ่าน `Dockerfile`
- ตรวจพบ container `cloudflared` ซ้ำที่ทำให้เกิด 502 และหยุด container ซ้ำนั้นแล้ว
- ตรวจ endpoint public หลัง deploy แล้วผ่าน

ไฟล์ที่เกี่ยวข้อง:

- `Dockerfile`
- `docker-compose.yaml`

### 2. ปิดปุ่มใน LINE

ปรับให้ LINE ไม่แนบ quick reply แล้ว แม้ภายใน flow ยังมี `choices/options` สำหรับใช้กับ dashboard หรือ logic ภายใน

ไฟล์ที่เกี่ยวข้อง:

- `src/lib/line.ts`

พฤติกรรมปัจจุบัน:

- ลูกค้าเห็นข้อความอย่างเดียว
- บอทไม่พูดว่า "กดปุ่ม" หรือ "เลือกจากปุ่มด้านล่าง"
- ถ้าต้องเลือกหมวด บอทจะให้ลูกค้าพิมพ์หมวดหรือสินค้าที่สนใจแทน

### 3. เพิ่ม Agent ใน OpenClaw

เพิ่ม Agent ใหม่ใน `.openclaw/workspace` และลงทะเบียนใน `.openclaw/openclaw.json`

Agent ที่มีตอนนี้:

- `intake` - ต้อนรับลูกค้า / hook / คำถามทั่วไป
- `advisor` - ตอบคำถามสินค้าแบบฉลาดจากข้อมูลโปรเจ็ค
- `qualifier` - เรียบเรียงคำถามเก็บข้อมูลให้เป็นธรรมชาติ
- `quote` - ระบุสินค้า / ประเมินราคา / ร่างใบเสนอราคา โดยใช้ผลจากระบบ
- `qc` - ตรวจราคาและใบเสนอราคา
- `router` - route งานไป Agent ที่เหมาะสม
- `handoff` - ส่งต่อทีมงานเมื่อข้อมูลไม่พอหรือเสี่ยงเดา

ไฟล์ที่เกี่ยวข้อง:

- `.openclaw/openclaw.json`
- `.openclaw/Dockerfile`
- `.openclaw/workspace/intake/AGENTS.md`
- `.openclaw/workspace/advisor/AGENTS.md`
- `.openclaw/workspace/qualifier/AGENTS.md`
- `.openclaw/workspace/quote/AGENTS.md`
- `.openclaw/workspace/qc/AGENTS.md`
- `.openclaw/workspace/router/AGENTS.md`
- `.openclaw/workspace/handoff/AGENTS.md`

### 4. ล็อกข้อมูลให้มาจากโปรเจ็คเท่านั้น

เพิ่มกฎใน Agent และ RAG prompt ว่าห้ามใช้ความรู้ทั่วไปของโมเดลหรือข้อมูลภายนอก

แหล่งข้อมูลที่อนุญาต:

- ข้อมูลที่แนบมาใน system/user prompt
- `data/knowledge.json`
- `data/categories.json`
- `data/approved-products.json`
- `knowledge/*`
- `pricelists/*`
- `price-rules/*`
- `bom/*`
- `rules/*`
- catalog/category/flow/context ที่ระบบส่งให้ระหว่าง runtime

กฎสำคัญ:

- ห้ามแต่งสินค้า รุ่น สเปก ราคา ระยะเวลา นโยบาย หรือส่วนลดเอง
- ถ้าไม่มีข้อมูลพอ ให้ตอบไม่ได้หรือส่งต่อทีมงาน
- ห้ามยกตัวอย่างจากตลาดทั่วไป เช่นประเภทสินค้าที่ไม่ได้อยู่ในข้อมูลโปรเจ็ค

ไฟล์ที่เกี่ยวข้อง:

- `src/lib/ai/ai1.ts`
- `.openclaw/workspace/*/AGENTS.md`
- `rules/ai1-hook.md`
- `rules/ai1-choice.md`
- `rules/ai1-qualify.md`

### 5. ปรับให้ตอบแบบ Advisor ก่อน Flow

ปัญหาเดิม:

- ลูกค้าพิมพ์ "สนใจรั้วตาข่ายครับ"
- บอทตอบแบบ flow แข็ง ๆ เช่น "เลือกขนาดที่ต้องการได้เลยครับ" หรือ "สรุปข้อมูลครบแล้ว"
- คำถามแทรกอย่าง "มีลวดตาข่ายแบบไหนครับ" บางครั้งถูกมองเป็นคำตอบ flow แทนที่จะตอบข้อมูลสินค้า

ปรับแล้ว:

- ถ้าข้อความเป็นคำถามสินค้า / ขอคำแนะนำ / สนใจสินค้า ระบบจะให้ `advisor` ตอบก่อน
- หลังตอบ advisor แล้ว ระบบตั้ง `pendingField` ของ qualify แบบเงียบ ๆ เพื่อให้ข้อความถัดไปแยกได้ว่าเป็นคำถามแทรกหรือคำตอบของ flow
- ถ้าลูกค้าถามแนว "มีแบบไหน / รุ่นไหน / มีอะไรบ้าง" ระบบจะตอบจาก catalog + category flow โดยตรง ไม่ให้ AI เดา

ไฟล์ที่เกี่ยวข้อง:

- `src/lib/flow/engine.ts`
- `src/lib/ai/ai1.ts`

## Agent ทำงานแบบไหน

### Intake Agent

หน้าที่:

- รับลูกค้าช่วงแรก
- ทักทาย
- จับ intent เบื้องต้น
- พาเข้าหมวดสินค้า

ข้อจำกัด:

- ไม่ถามชื่อ เบอร์ จำนวน ตั้งแต่ข้อความแรก
- ไม่อ้างว่ามีปุ่มใน LINE
- ไม่เติมข้อมูลสินค้านอกโปรเจ็ค

### Product Advisor Agent

หน้าที่:

- ตอบคำถามสินค้าแบบเป็นธรรมชาติ
- แนะนำตัวเลือกจากข้อมูลในโปรเจ็ค
- ตอบก่อน flow เมื่อข้อความลูกค้าเป็นคำถามหรือความสนใจสินค้า

ตัวอย่างกรณีใช้งาน:

- "สนใจรั้วตาข่ายครับ"
- "มีลวดตาข่ายแบบไหนครับ"
- "ล้อมบ้านใช้รุ่นไหนดี"
- "ล้อมไก่ใช้แบบไหนดี"

ถ้าข้อมูลไม่พอ:

- ต้อง `can_answer=false`
- ระบบจะส่งให้ทีมงานตอบหรือเข้าคิว learning

### Smart Qualifier Agent

หน้าที่:

- ทำให้คำถามเก็บข้อมูลสั้นและเป็นภาษาคน
- ถามทีละเรื่อง
- ไม่แย่งตอบข้อมูลสินค้า

ตัวอย่าง:

- จากคำถาม flow ดิบ "อยากได้สูงประมาณเท่าไรดีครับ"
- เรียบเรียงเป็นภาษาคุย LINE แต่ห้ามเปลี่ยนความหมาย

### Quote Agent

หน้าที่:

- ระบุสินค้าใน catalog
- ประเมินว่าใช้ราคามาตรฐานหรือแตก BOM
- ร่างใบเสนอราคาจาก `PriceResult`

ข้อจำกัด:

- ห้ามคิดราคาเอง
- ห้ามเปลี่ยนตัวเลขจากระบบ
- ถ้าสินค้าไม่อยู่ใน catalog ให้ส่งต่อทีมงาน

### QC Agent

หน้าที่:

- ตรวจราคาก่อนส่ง
- ตรวจคณิตศาสตร์ของใบเสนอราคา
- reject ถ้าสงสัยหรือข้อมูลไม่ครบ

### Router Agent

หน้าที่:

- เลือกว่าจะให้ Agent ไหนทำงานต่อ
- คำถามสินค้าไป `advisor`
- เก็บข้อมูลไป `qualifier`
- ราคา/ใบเสนอราคาไป `quote`
- ตรวจราคาไป `qc`
- ไม่พอหรือเสี่ยงเดาไป `handoff`

### Human Handoff Agent

หน้าที่:

- ร่างข้อความส่งต่อลูกค้า
- สรุปเคสให้ทีมงาน
- ใช้เมื่อข้อมูลไม่พอ งานซับซ้อน ราคาเฉพาะ หรือคำถามนอก policy

## LINE Flow ปัจจุบัน

### ภาพรวม

1. ลูกค้าทัก LINE
2. ระบบสร้างหรือดึง active case
3. ตรวจข้อความพิเศษ เช่น รูป, loss signal, await contact
4. เข้า intake stage: `hook`, `choice`, หรือ `qualify`
5. ถ้าเป็นคำถามสินค้า ให้ Advisor ตอบก่อน
6. ถ้าเป็นคำตอบของ flow ให้บันทึก answer แล้วถาม field ถัดไป
7. ถ้าข้อมูลครบ เข้าขั้น identify/quote/scoring/QC ตามระบบเดิม

### Stage: Hook

ใช้ตอนเริ่มบทสนทนา

พฤติกรรม:

- ถ้าจับหมวดได้และข้อความควรใช้ advisor จะตั้งหมวดและให้ advisor ตอบทันที
- ถ้าเป็นคำถามทั่วไป จะค้นฐานความรู้
- ถ้าไม่ชัด จะทักทายและชวนบอกหมวดหรือสินค้าที่สนใจ

### Stage: Choice

ใช้ตอนรอลูกค้าบอกหมวดสินค้า

พฤติกรรม:

- map keyword ไปหมวดใน `data/categories.json` หรือ `data/approved-products.json`
- ถ้าไม่พบหมวดและเป็นคำถาม จะให้ knowledge/RAG ตอบ
- ถ้าไม่พบจริง ๆ จะถามให้ลูกค้าบอกหมวดหรือสินค้าอีกครั้ง

### Stage: Qualify

ใช้ตอนเลือกหมวดแล้วและต้องเก็บข้อมูลต่อ

พฤติกรรม:

- ถ้าลูกค้าถามแทรก จะตอบจาก knowledge/RAG/catalog ก่อน
- ถ้าคำถามเป็นแนว "มีแบบไหน / รุ่นไหน" จะตอบจาก catalog + flow deterministic
- ถ้าลูกค้าตอบตรง field ที่ค้างอยู่ จะบันทึกคำตอบ
- ถ้าครบ required field จะสรุปและเข้าสู่การประเมินราคา

## ตัวอย่างที่ทดสอบแล้ว

### ข้อความ: "สนใจรั้วตาข่ายครับ"

พฤติกรรมที่ต้องการ:

- ตอบแบบ advisor
- อธิบายตัวเลือกจากข้อมูลโปรเจ็ค
- ไม่ถาม flow แข็ง ๆ ทันที

ผลที่ได้:

- ตอบ Chain Link สูง 1.5 ม. และ 2.0 ม.
- ถามต่อเรื่องการใช้งานเพื่อแนะนำให้ตรงงาน

### ข้อความต่อมา: "มีลวดตาข่ายแบบไหนครับ"

พฤติกรรมที่ต้องการ:

- ไม่ตอบแค่ "สนใจตาข่ายแบบไหนครับ"
- ไม่แต่ง Chicken Wire / กันนก / ประเภทนอกโปรเจ็ค
- ตอบจากข้อมูลที่มีในโปรเจ็ค

ผลที่ได้:

- แสดงสินค้าที่มีใน catalog
- แสดงแบบ/สเปกจาก category flow เช่น ขนาดช่อง ความยาวม้วน และสเปกลวดตาข่าย

## ไฟล์สำคัญที่แก้

- `Dockerfile`
- `src/lib/line.ts`
- `src/lib/claude.ts`
- `src/lib/ai/ai1.ts`
- `src/lib/flow/engine.ts`
- `.openclaw/openclaw.json`
- `.openclaw/Dockerfile`
- `.openclaw/workspace/*/AGENTS.md`
- `rules/ai1-hook.md`
- `rules/ai1-choice.md`
- `rules/ai1-qualify.md`

## คำสั่งที่ใช้ตรวจสอบ

Type check:

```bash
node node_modules/typescript/bin/tsc --noEmit
```

Build:

```bash
docker compose build nextjs
```

Deploy Next.js container:

```bash
docker compose up -d --no-deps nextjs
```

Restart OpenClaw:

```bash
docker compose restart openclaw
```

ตรวจ webhook:

```bash
curl -i https://mac.kgarden.co.th/api/line/webhook
```

## หมายเหตุสำคัญ

- โปรเจ็คนี้ไม่มี `.git` ใน root ตอนตรวจล่าสุด จึงไม่ได้บันทึก diff ผ่าน git
- ถ้าจะแก้ข้อมูลสินค้า ให้แก้ที่ฐานข้อมูลโปรเจ็ค เช่น `data/knowledge.json`, `data/categories.json`, `data/approved-products.json`, `pricelists/*`
- ถ้าอยากให้บอทตอบสินค้าใหม่ได้ ต้องเพิ่มข้อมูลในโปรเจ็คก่อน ไม่ควรปล่อยให้ AI เดาเอง
- ถ้า public webhook กลับไป 502 ให้ตรวจ container `cloudflared` ซ้ำและสถานะ `nextjs`
