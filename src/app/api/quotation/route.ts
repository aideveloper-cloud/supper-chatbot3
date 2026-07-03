import { NextRequest, NextResponse } from 'next/server';
import { getQuoteTemplate, saveQuoteTemplate } from '@/lib/quote-template-store';
import { DEFAULT_QUOTE_TEMPLATE } from '@/lib/quote-render';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true, template: getQuoteTemplate(), default: DEFAULT_QUOTE_TEMPLATE });
}

// POST { action:'save'|'reset', template? }
export async function POST(req: NextRequest) {
  let b: { action?: string; template?: Record<string, unknown> } = {};
  try { b = await req.json(); } catch { /* ignore */ }
  if (b.action === 'reset') return NextResponse.json({ ok: true, template: saveQuoteTemplate(DEFAULT_QUOTE_TEMPLATE) });
  if (b.action === 'save') return NextResponse.json({ ok: true, template: saveQuoteTemplate(b.template || {}) });
  return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
}
