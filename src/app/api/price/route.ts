import { NextRequest, NextResponse } from 'next/server';
import { listPriceRules, type PriceKind } from '@/lib/price-rules-store';

export const dynamic = 'force-dynamic';

const KINDS: PriceKind[] = ['checker', 'qc'];

export async function GET(req: NextRequest) {
  const kind = (req.nextUrl.searchParams.get('kind') || 'checker') as PriceKind;
  if (!KINDS.includes(kind)) return NextResponse.json({ ok: false }, { status: 400 });
  return NextResponse.json({ ok: true, kind, rules: listPriceRules(kind) });
}

// 🔒 ล็อกตายตัว — กฎ Price Checker/QC แก้ได้ที่ไฟล์โดยทีมพัฒนาเท่านั้น ไม่เปิดให้แก้ผ่าน UI/API
export async function POST() {
  return NextResponse.json({ ok: false, error: 'Price Checker/QC ถูกล็อก — แก้ที่ไฟล์ price-rules/ เท่านั้น' }, { status: 403 });
}
