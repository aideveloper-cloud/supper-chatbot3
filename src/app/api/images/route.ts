import { NextRequest, NextResponse } from 'next/server';
import { listImages, addImage, updateImage, deleteImage } from '@/lib/image-library-store';

export const dynamic = 'force-dynamic';

const str = (v: unknown, max: number) => String(v ?? '').slice(0, max);

export async function GET() {
  return NextResponse.json({ ok: true, items: listImages() });
}

// POST { action:'add'|'update'|'delete', dataUrl?, url?, id?, label?, category? }
export async function POST(req: NextRequest) {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* ignore */ }
  try {
    switch (b.action) {
      case 'add': {
        const item = addImage({ dataUrl: b.dataUrl ? str(b.dataUrl, 8_000_000) : undefined, url: b.url ? str(b.url, 500) : undefined, label: str(b.label, 200), category: str(b.category, 50) });
        return NextResponse.json({ ok: true, item });
      }
      case 'update':
        updateImage(str(b.id, 100), { label: str(b.label, 200), category: str(b.category, 50) });
        return NextResponse.json({ ok: true });
      case 'delete':
        deleteImage(str(b.id, 100));
        return NextResponse.json({ ok: true });
      default:
        return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
