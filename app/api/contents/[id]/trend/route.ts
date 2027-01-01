import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { hydrateEnv } from '@/lib/secrets';
import { trendFor } from '@/lib/trends';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** 작업대 › 인기 영상 분석: 지금 이 콘텐츠의 주제로 다시 찾고 상위 5편을 뜯어봄 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'work');
  if (g.deny) return g.deny;
  try {
    await hydrateEnv();
    const { data: c } = await sbAdmin().from('contents').select('*').eq('id', params.id).single();
    if (!c) return NextResponse.json({ error: '콘텐츠 없음' }, { status: 404 });
    return NextResponse.json({ trend: await trendFor(c, c.research ? 'plan' : 'research', { force: true, studies: 5, budgetMs: 200_000 }) });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
