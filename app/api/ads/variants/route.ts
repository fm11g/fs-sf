import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { makeVariants } from '@/lib/ads';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** { id } 완성된 원본 광고 → 구매심리 기반 세부 타겟별 5버전 (렌더 워커가 완성 직후 자동 호출 · 화면에서 직접) */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'ads', 'work');
  if (g.deny) return g.deny;
  const { id } = await req.json().catch(() => ({}));
  if (!id) return NextResponse.json({ error: 'id 필요' }, { status: 400 });
  try { return NextResponse.json({ ok: true, ...(await makeVariants(String(id), g.me.email)) }); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }); }
}
