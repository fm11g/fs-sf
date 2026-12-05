import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { runLeadInsight } from '@/lib/lead-insight';
import { syncLeads } from '@/lib/tpf-site';
import { hydrateEnv } from '@/lib/secrets';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** 최근 DB 분석 리포트 (최대 5개) */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'sop');
  if (g.deny) return g.deny;
  const { data, error } = await sbAdmin().from('lead_insights').select('*').order('created_at', { ascending: false }).limit(5);
  if (error) return NextResponse.json({ items: [], error: `${error.message} — 공장 Supabase 에 setup/supabase-all-in-one.sql 실행 필요(021)` });
  return NextResponse.json({ items: data || [] });
}

/** { days?, force? } → 홈페이지 DB 수 받기 → 분석 → 단계별 SOP 보완 제안 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'sop', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  try {
    await hydrateEnv();
    await syncLeads().catch(() => null);
    const r = await runLeadInsight({ days: b.days ? Number(b.days) : undefined, force: !!b.force });
    return NextResponse.json({ ok: true, insight: r.insight });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
