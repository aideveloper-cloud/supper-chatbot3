import Anthropic from '@anthropic-ai/sdk';
import { env } from './env';

// ───────── ตัวเรียก AI API (ใช้โดย AI-1 / AI-2) ─────────

let _client: Anthropic | null = null;
function client(): Anthropic {
  if (!_client) _client = new Anthropic({ apiKey: env.anthropicKey });
  return _client;
}

/**
 * เรียก AI แล้วบังคับให้ตอบเป็น JSON ตาม system/ผู้ใช้ที่ให้
 * ถ้า OPENCLAW_URL set → route ผ่าน OpenClaw gateway แทน
 * ถ้า AI_PROVIDER=openai → route ผ่าน OpenAI API โดยตรง
 * คืน object ที่ parse แล้ว (โยน error ถ้า parse ไม่ได้)
 */
export async function askJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
  agentKey?: 'intake' | 'quote' | 'qc' | 'router' | 'advisor' | 'qualifier' | 'handoff';
  sessionKey?: string;
  timeoutMs?: number;
}): Promise<T> {
  if (env.openclawUrl && env.openclawToken) {
    return callOpenClaw<T>({ ...opts, agentKey: opts.agentKey ?? 'router' });
  }
  if (env.aiProvider === 'openai') {
    return callOpenAi<T>(opts);
  }
  const res = await client().messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 1500,
    system: opts.system,
    messages: [{ role: 'user', content: opts.user }],
  });
  const block = res.content.find((b) => b.type === 'text');
  const text = block && block.type === 'text' ? block.text : '';
  return parseJson<T>(text);
}

async function callOpenAi<T>(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<T> {
  if (!env.openaiKey) throw new Error('AI_PROVIDER=openai แต่ยังไม่มี OPENAI_API_KEY');
  const controller = opts.timeoutMs ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal: controller?.signal,
    headers: {
      'Authorization': `Bearer ${env.openaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model.trim(),
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: opts.user },
      ],
      max_completion_tokens: opts.maxTokens ?? 1500,
    }),
  }).finally(() => { if (timer) clearTimeout(timer); });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json() as { choices?: Array<{ message?: { content?: string | null } }> };
  const text = data.choices?.[0]?.message?.content ?? '';
  return parseJson<T>(text);
}

async function callOpenClaw<T>(opts: {
  agentKey: string;
  system: string;
  user: string;
  maxTokens?: number;
  sessionKey?: string;
  timeoutMs?: number;
}): Promise<T> {
  const sessionKey = opts.sessionKey || `stateless:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const controller = opts.timeoutMs ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs) : undefined;
  const res = await fetch(`${env.openclawUrl}/v1/chat/completions`, {
    method: 'POST',
    signal: controller?.signal,
    headers: {
      'Authorization': `Bearer ${env.openclawToken}`,
      'Content-Type': 'application/json',
      'x-openclaw-session-key': `super-chatbot:${opts.agentKey}:${sessionKey}`,
    },
    body: JSON.stringify({
      model: `openclaw/${opts.agentKey}`,
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: opts.user },
      ],
      max_tokens: opts.maxTokens ?? 1500,
    }),
  }).finally(() => { if (timer) clearTimeout(timer); });
  if (!res.ok) throw new Error(`OpenClaw ${res.status}: ${await res.text()}`);
  const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = data.choices?.[0]?.message?.content ?? '';
  return parseJson<T>(text);
}

export interface VisionImage { data: string; mediaType: string } // data = base64 (ไม่มี prefix)

/** เรียก Claude แบบเห็นรูป (vision) แล้วบังคับตอบ JSON — ใช้ Anthropic SDK โดยตรง (ไม่ผ่าน OpenClaw) */
export async function askVisionJson<T>(opts: {
  model: string;
  system: string;
  user: string;
  images: VisionImage[];
  maxTokens?: number;
}): Promise<T> {
  if (!env.anthropicKey) throw new Error('Vision ต้องใช้ ANTHROPIC_API_KEY (OpenClaw gateway ยังไม่รองรับรูป)');
  const imageBlocks = opts.images.slice(0, 5).map((im) => ({
    type: 'image' as const,
    source: { type: 'base64' as const, media_type: im.mediaType as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp', data: im.data },
  }));
  const res = await client().messages.create({
    model: opts.model,
    max_tokens: opts.maxTokens ?? 1000,
    system: opts.system,
    messages: [{ role: 'user', content: [...imageBlocks, { type: 'text', text: opts.user }] }],
  });
  const block = res.content.find((b) => b.type === 'text');
  const text = block && block.type === 'text' ? block.text : '';
  return parseJson<T>(text);
}

/** ดึง JSON ก้อนแรกจากข้อความ (เผื่อโมเดลใส่ ```json หรือคำอธิบายมาด้วย) */
export function parseJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('ไม่พบ JSON ในคำตอบ AI: ' + text.slice(0, 200));
  return JSON.parse(raw.slice(start, end + 1)) as T;
}
