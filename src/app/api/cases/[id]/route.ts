import { NextRequest, NextResponse } from 'next/server';
import { getCase, getMessages, getEvents } from '@/lib/crm';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const c = getCase(params.id);
  if (!c) return NextResponse.json({ ok: false, error: 'ไม่พบเคส' }, { status: 404 });
  return NextResponse.json({ ok: true, case: c, messages: getMessages(c.id), events: getEvents(c.id) });
}
