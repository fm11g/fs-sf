import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { getSettings } from '@/lib/settings';
import { FLOW_META, flowKind, flowOrder, validOrder, type FlowKind } from '@/lib/motion-guide';

export const dynamic = 'force-dynamic';

/** 작업대 › 02 기획 › 영상 구성 — 이 콘텐츠의 종류 · 장면 구성 · 종류별 설정 기본 순서 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  const s: any = await getSettings();
  const { data: c, error } = await sbAdmin().from('contents').select('*').eq('id', params.id).single();
  if (!c) return NextResponse.json({ error: error?.message || '콘텐츠 없음' }, { status: 404 });
  const dbMissing = !('content_kind' in c);
  const kind = c.content_kind || 'briefing';
  const defaults = Object.fromEntries((Object.keys(FLOW_META) as FlowKind[]).map((k) => [k, flowOrder(s[FLOW_META[k].setting], k)]));
  const own = validOrder(c.editorial?.flow_order, kind) ? c.editorial.flow_order : null;
  // 조사가 다른 종류 기준이면 알려 줌 (팁 · 정보는 전용 조사 항목이 있어야 장면이 잘 채워짐)
  const r = c.research || {};
  const researchKind = r.review ? 'review' : r.issue?.hook ? 'issue' : r.info ? 'info' : r.tip ? 'tip' : r.program || r.briefing ? 'briefing' : null;
  return NextResponse.json({ kind, flow: flowKind(kind), own, defaults, researchKind, dbMissing });
}
