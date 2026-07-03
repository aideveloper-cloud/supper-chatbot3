import { NextResponse } from 'next/server';
import { runQuotationFollowups, ensureFollowupScheduler } from '@/lib/followup';

export const dynamic = 'force-dynamic';

// เรียกเพื่อกวาดเคสติดตาม 3 วันทันที (ใช้ตอนทดสอบ หรือให้ cron ภายนอกยิงมา)
export async function GET() {
  ensureFollowupScheduler();
  const sent = await runQuotationFollowups();
  return NextResponse.json({ ok: true, sent });
}
