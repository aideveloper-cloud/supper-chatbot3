import { NextRequest, NextResponse } from 'next/server';
import { listCases, getMessages } from '@/lib/crm';
import { classifyStage, classifyAllAI, STAGES } from '@/lib/journey';
import { allStageLogicText } from '@/lib/journey-logic-store';
import { aiMock } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const useAi = req.nextUrl.searchParams.get('ai') === '1' && !aiMock();
  const cases = listCases();
  const texts: Record<string, string> = {};
  for (const c of cases) texts[c.id] = getMessages(c.id).filter((m) => m.role === 'customer').map((m) => m.text).join(' ');

  // จัด stage ด้วย AI (อ่าน logic) ถ้าเปิดโหมด AI — ไม่งั้นใช้กฎ
  const aiResult = useAi
    ? await classifyAllAI(cases.map((c) => ({ id: c.id, name: c.customerName, status: c.status, text: texts[c.id] })), allStageLogicText())
    : {};

  const items = cases.map((c) => {
    const rule = classifyStage(c, texts[c.id]);
    const r = aiResult[c.id] || rule;
    return {
      id: c.id, lineUserId: c.lineUserId, customerName: c.customerName, contact: c.contact,
      productQuery: c.productQuery, status: c.status, total: c.total, leadTier: c.leadTier, updatedAt: c.updatedAt,
      province: c.province, quantity: c.quantity, unit: c.unit, notes: c.notes,
      quoteSentAt: c.quoteSentAt, followupSentAt: c.followupSentAt,
      stage: r.stage, reason: r.reason, by: aiResult[c.id] ? 'ai' : 'rule',
    };
  });

  const counts: Record<string, number> = {};
  for (const s of STAGES) counts[s.key] = items.filter((i) => i.stage === s.key).length;

  return NextResponse.json({ ok: true, stages: STAGES, items, counts, total: items.length, aiUsed: useAi });
}
