import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { listBomFiles, saveBomFile, deleteBomFile, parseBomMd, listCategoryLogic, saveCategoryLogic, BOM_CATEGORIES } from '@/lib/bom-store';
import { rule } from '@/lib/rules';

export const dynamic = 'force-dynamic';

const RULE_WHITELIST = ['bom-rules', 'bom-evaluation'];
const LOGIC_KEYS = BOM_CATEGORIES.map((c) => c.key);

export async function GET() {
  const files = listBomFiles().map((f) => ({
    name: f.name,
    content: f.content,
    parsed: parseBomMd(f.content).map((d) => ({ code: d.code, lines: d.bom.length })),
  }));
  const rules = RULE_WHITELIST.map((n) => ({ name: n, content: rule(n) }));
  return NextResponse.json({ ok: true, files, rules, logic: listCategoryLogic() });
}

// POST { action:'save'|'delete'|'save_rule'|'save_logic', name, content, key }
export async function POST(req: NextRequest) {
  const b = await req.json();
  try {
    if (b.action === 'save') {
      const fn = saveBomFile(String(b.name || 'bom.md'), String(b.content || ''));
      return NextResponse.json({ ok: true, name: fn });
    }
    if (b.action === 'delete') {
      deleteBomFile(String(b.name));
      return NextResponse.json({ ok: true });
    }
    if (b.action === 'save_rule') {
      const n = String(b.name);
      if (!RULE_WHITELIST.includes(n)) return NextResponse.json({ ok: false, error: 'แก้ได้เฉพาะกฎ BOM' }, { status: 400 });
      fs.writeFileSync(path.join(process.cwd(), 'rules', n + '.md'), String(b.content || ''), 'utf8');
      return NextResponse.json({ ok: true });
    }
    if (b.action === 'save_logic') {
      const key = String(b.key || '');
      if (!LOGIC_KEYS.includes(key)) return NextResponse.json({ ok: false, error: 'หมวด BOM ไม่ถูกต้อง' }, { status: 400 });
      saveCategoryLogic(key, String(b.content || ''));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
