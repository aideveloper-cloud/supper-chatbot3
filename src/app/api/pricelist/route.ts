import { NextRequest, NextResponse } from 'next/server';
import {
  listPriceLists, getPriceList, savePriceList, deletePriceList,
  parsePanelRows, allPanelRows, renderIndexMd, lookupPanel, buildIndex,
  allPostRows, allAccessories, renderPostIndexMd, lookupPost, buildPostIndex,
  allDoorRows, renderDoorIndexMd, lookupDoor, buildDoorIndex,
} from '@/lib/pricelist-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  // lookup ค่าแผง
  if (sp.get('lookup')) {
    const m = lookupPanel(allPanelRows(), {
      model: sp.get('model') || undefined, surface: sp.get('surface') || undefined,
      height: sp.get('height') ? Number(sp.get('height')) : undefined,
      width: sp.get('width') ? Number(sp.get('width')) : undefined,
      wire: sp.get('wire') || undefined, mesh: sp.get('mesh') || undefined,
    });
    return NextResponse.json({ ok: true, match: m });
  }
  // lookup ค่าเสา
  if (sp.get('lookupPost')) {
    const m = lookupPost(allPostRows(), {
      surface: sp.get('surface') || undefined, type: sp.get('type') || undefined,
      size: sp.get('size') || undefined, thickness: sp.get('thickness') || undefined,
      height: sp.get('height') ? Number(sp.get('height')) : undefined,
    });
    return NextResponse.json({ ok: true, match: m });
  }
  // lookup ประตู
  if (sp.get('lookupDoor')) {
    const m = lookupDoor(allDoorRows(), {
      type: sp.get('type') || undefined,
      height: sp.get('height') ? Number(sp.get('height')) : undefined,
      width: sp.get('width') ? Number(sp.get('width')) : undefined,
    });
    return NextResponse.json({ ok: true, match: m });
  }
  const files = listPriceLists().map((name) => {
    const c = getPriceList(name);
    return { name, panelRows: parsePanelRows(c).length };
  });
  const panel = allPanelRows();
  const posts = allPostRows();
  const doors = allDoorRows();
  return NextResponse.json({
    ok: true, files,
    panel: { total: panel.length, index: renderIndexMd(panel), groups: buildIndex(panel) },
    post: { total: posts.length, index: renderPostIndexMd(posts), groups: buildPostIndex(posts) },
    door: { total: doors.length, index: renderDoorIndexMd(doors), groups: buildDoorIndex(doors) },
    accessories: allAccessories(),
  });
}

// POST { action:'save'|'delete', name, content }
export async function POST(req: NextRequest) {
  const b = await req.json();
  try {
    if (b.action === 'save') {
      const fn = savePriceList(String(b.name || 'pricelist.md'), String(b.content || ''));
      return NextResponse.json({ ok: true, name: fn });
    }
    if (b.action === 'delete') { deletePriceList(String(b.name)); return NextResponse.json({ ok: true }); }
    return NextResponse.json({ ok: false, error: 'action ไม่ถูกต้อง' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 400 });
  }
}
