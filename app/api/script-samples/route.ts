import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { can, canStep } from '@/lib/perms';
import { deleteSample, listSamples, saveSample } from '@/lib/script-samples';

export const dynamic = 'force-dynamic';

/** 참고 대사 샘플 목록 (?all=1 이면 꺼 둔 샘플 포함) — 대사 샘플 화면 또는 03 대사 단계 권한 */
export async function GET(req: NextRequest) {
  const g = await guard(req);
  if (g.deny) return g.deny;
  if (!can(g.me, 'script_samples') && !canStep(g.me, 'script')) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 });
  try {
    return NextResponse.json({ samples: await listSamples({ all: req.nextUrl.searchParams.get('all') === '1' }) });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

/**
 * { action: 'save', sample: { id?, title, body, note, tags, source_url, is_default, active } }   저장 (03 대사 단계 작업자도 '이 대사를 샘플로 저장' 가능)
 * { action: 'delete', id }
 */
export async function POST(req: NextRequest) {
  const g = await guard(req);
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  const by = g.me?.name || g.me?.username || g.me?.email || 'admin';
  try {
    if (b.action === 'save') {
      if (!can(g.me, 'script_samples', 'work') && !(canStep(g.me, 'script', 'work') && !b.sample?.id)) return NextResponse.json({ error: '샘플 저장 권한이 없습니다' }, { status: 403 });
      return NextResponse.json({ sample: await saveSample(b.sample || {}, by) });
    }
    if (b.action === 'delete') {
      if (!can(g.me, 'script_samples', 'work')) return NextResponse.json({ error: '삭제 권한이 없습니다' }, { status: 403 });
      await deleteSample(Number(b.id));
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'action 확인' }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
