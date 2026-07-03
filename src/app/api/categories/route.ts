import { NextRequest, NextResponse } from 'next/server';
import {
  getCategories, saveCategories, addCategory, removeCategory,
  renameCategory, addKeyword, removeKeyword,
} from '@/lib/categories-store';
import type { Category } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true, categories: getCategories() });
}

// POST { action, key?, label?, keyword?, categories? }
export async function POST(req: NextRequest) {
  const b = await req.json();
  try {
    let categories: Category[];
    switch (b.action) {
      case 'add_category': categories = addCategory(String(b.label || '')); break;
      case 'remove_category': categories = removeCategory(String(b.key)); break;
      case 'rename_category': categories = renameCategory(String(b.key), String(b.label || '')); break;
      case 'add_keyword': categories = addKeyword(String(b.key), String(b.keyword || '')); break;
      case 'remove_keyword': categories = removeKeyword(String(b.key), String(b.keyword || '')); break;
      case 'set': categories = saveCategories(Array.isArray(b.categories) ? b.categories : []); break;
      default: return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
    }
    return NextResponse.json({ ok: true, categories });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
