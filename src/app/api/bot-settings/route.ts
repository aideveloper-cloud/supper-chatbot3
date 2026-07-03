import { NextRequest, NextResponse } from 'next/server';
import { getBotSettings, setBotSettings, type BotSettings } from '@/lib/bot-settings-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true, settings: getBotSettings() });
}

// POST { active?, startDate? }
export async function POST(req: NextRequest) {
  let b: { mode?: unknown; startDate?: unknown; replyDelaySec?: unknown } = {};
  try { b = await req.json(); } catch { /* ignore */ }
  const patch: Partial<BotSettings> = {};
  if (b.mode !== undefined && ['live', 'learn', 'off'].includes(String(b.mode))) patch.mode = String(b.mode) as BotSettings['mode'];
  if (b.startDate !== undefined) patch.startDate = b.startDate ? String(b.startDate).slice(0, 10) : null;
  if (b.replyDelaySec !== undefined) patch.replyDelaySec = Number(b.replyDelaySec) || 0;
  return NextResponse.json({ ok: true, settings: setBotSettings(patch) });
}
