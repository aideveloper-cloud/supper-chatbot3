// ───────── ค่าตั้งระบบ + ตรวจ mock mode ─────────

export const env = {
  lineToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || '',
  lineSecret: process.env.LINE_CHANNEL_SECRET || '',
  aiProvider: process.env.AI_PROVIDER || 'openai',
  openaiKey: process.env.OPENAI_API_KEY || '',
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  ai1Model: process.env.AI1_MODEL || 'gpt-5.5',
  ai2Model: process.env.AI2_MODEL || 'gpt-5.5',
  threshold: Number(process.env.APPROVAL_THRESHOLD || 50000),
  forceMock: process.env.MOCK_MODE === '1',
  // โดเมนสาธารณะของแอป (เช่น https://bot.example.com) — ใช้ทำลิงก์รูปที่อัปโหลดให้ LINE ดึงได้
  appBaseUrl: (process.env.APP_BASE_URL || '').replace(/\/$/, ''),
  // OpenClaw gateway (ถ้าไม่ set → AI calls ไปหา Anthropic SDK โดยตรง)
  openclawUrl: (process.env.OPENCLAW_URL || '').replace(/\/$/, ''),
  openclawToken: process.env.OPENCLAW_TOKEN || '',
  // เรียบเรียงคำถาม qualify ให้เป็นธรรมชาติด้วย AI (โหมด live) — ปิดด้วย NATURAL_PHRASING=0
  naturalPhrasing: process.env.NATURAL_PHRASING !== '0',
};

/** ไม่มี API key และไม่มี OpenClaw (หรือบังคับ mock) → AI ทำงานแบบจำลอง
 *  Docker mode: ไม่มี ANTHROPIC_API_KEY แต่มี OPENCLAW_URL → ไม่ mock (ใช้ OpenClaw) */
export const aiMock = () => env.forceMock || (!env.openaiKey && !env.anthropicKey && !env.openclawUrl);

/** ไม่มี LINE token (หรือบังคับ mock) → ไม่ยิง LINE จริง แค่บันทึกไว้ */
export const lineMock = () => env.forceMock || !env.lineToken;
