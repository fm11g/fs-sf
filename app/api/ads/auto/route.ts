import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { dbHint, requestRender, type AdAuto } from '@/lib/ads';
import { writeSays } from '@/lib/ad-say';
import { composeScene } from '@/lib/ad-compose';
import { autoPlan, autoScript, clipNow } from '@/lib/ad-auto';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 *  { id, start: { script, video, hook, brief } }  전부 자동 시작 → 렌더 워커가 아래 단계를 차례로 부름
 *  { id, step: 'script' | 'plan' }                (워커) AI 대본 · 장면별 영상 계획
 *  { id, clip: sceneId }                          (편집기) 장면 하나 바로 만들기
 *  { id, step: 'read', items: [{ id, text }] }    (워커 · 편집기) Claude 읽기 대본
 *  { id, compose: sceneId, narration, again }     (편집기) 대사에 맞는 화면 구성
 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'ads', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({})), id = String(b.id || '');
  try {
    if (b.start) {
      const o = b.start, pick = <T extends string>(v: any, xs: T[]) => (xs.includes(v) ? v : xs[0]) as T;
      const auto: AdAuto = { state: 'queued', script: pick(o.script, ['keep', 'ref', 'brief']), video: pick(o.video, ['all', 'empty', 'off']), hook: !!o.hook, brief: String(o.brief || '').slice(0, 1500) };
      if (auto.script === 'brief' && auto.brief.trim().length < 10) throw new Error('어떤 광고인지 한두 문장으로 적어 주세요');
      return NextResponse.json({ ok: true, job: await requestRender(id, auto) });
    }
    if (b.step === 'script') return NextResponse.json(await autoScript(id, g.me.email));
    if (b.step === 'read') return NextResponse.json(await writeSays(Array.isArray(b.items) ? b.items : [], { adId: id, by: g.me.email }));
    if (b.step === 'plan') return NextResponse.json(await autoPlan(id, g.me.email));
    if (b.compose) return NextResponse.json(await composeScene(id, String(b.compose), String(b.narration || ''), !!b.again, g.me.email));
    if (b.clip) return NextResponse.json(await clipNow(id, String(b.clip), g.me.email));
    return NextResponse.json({ error: '요청 형식 오류' }, { status: 400 });
  } catch (e: any) { return NextResponse.json({ error: dbHint(e.message) }, { status: 400 }); }
}
