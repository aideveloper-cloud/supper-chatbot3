import { NextRequest, NextResponse } from 'next/server';
import { getCategories, getFlow, setQualify, defaultQualifyFlow } from '@/lib/categories-store';
import type { QualifyStep } from '@/lib/types';

export const dynamic = 'force-dynamic';

// คืนทุกหมวดพร้อม flow ที่ใช้จริง (effective)
export async function GET() {
  const cats = getCategories().map((c) => ({
    key: c.key,
    label: c.label,
    priceable: c.productCodes.length > 0,
    productCodes: c.productCodes,
    steps: getFlow(c),
    isCustom: !!(c.qualifyFlow && c.qualifyFlow.length),
  }));
  return NextResponse.json({ ok: true, categories: cats });
}

// POST { action:'set_qualify', key, steps }  |  { action:'reset', key }
export async function POST(req: NextRequest) {
  const b = await req.json();
  try {
    if (b.action === 'set_qualify') {
      const steps = (Array.isArray(b.steps) ? b.steps : []).map((s: Partial<QualifyStep>, i: number) => ({
        id: s.id || s.field || 'step' + i,
        field: String(s.field || 'field' + i).trim(),
        question: String(s.question || '').trim(),
        options: Array.isArray(s.options) ? s.options.map((o) => String(o).trim()).filter(Boolean) : [],
        required: s.required !== false,
        showIf: s.showIf && s.showIf.field ? { field: String(s.showIf.field), equals: String(s.showIf.equals) } : undefined,
      }));
      setQualify(String(b.key), steps);
    } else if (b.action === 'reset') {
      const cat = getCategories().find((c) => c.key === b.key);
      if (cat) setQualify(String(b.key), defaultQualifyFlow(cat));
    } else {
      return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
