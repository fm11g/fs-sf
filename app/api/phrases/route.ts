import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { can, canStep } from '@/lib/perms';
import { dataRepoConfig } from '@/lib/github-data';
import { flushExports } from '@/lib/export';
import { hydrateEnv } from '@/lib/secrets';
import { getSettings } from '@/lib/settings';
import { collectAd, collectContent, listPhrases, setPhrase, sweepPhrases } from '@/lib/phrases';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** 문구 보관함 목록 ?kind=&slot=&beat=&q=&sort=new|best&only=pinned|edited|hidden&page= — 대사 샘플 · 대사 단계 · 편집기 권한 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'board');
  if (g.deny) return g.deny;
  if (!can(g.me, 'script_samples') && !canStep(g.me, 'script') && !can(g.me, 'editor', 'work')) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 });
  const p = Object.fromEntries(req.nextUrl.searchParams) as any;
  try {
    const r = await listPhrases({ ...p, page: Number(p.page) || 0, size: Number(p.size) || 50 });
    await hydrateEnv();
    const s: any = await getSettings().catch(() => ({})), cfg = dataRepoConfig(s);
    return NextResponse.json({ ...r, off: s.phrases_off === true, github: s.export_github !== false && cfg.repo ? `https://github.com/${cfg.repo}/tree/${cfg.branch}/data/phrases` : null });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

/** { action: 'set', id, pinned?, hidden? } · { action: 'sweep', offset } 지난 영상 모으기 · { action: 'collect', content_id | ad_id } 워커가 완성 직후 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'script_samples', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'set') { await setPhrase(Number(b.id), b); return NextResponse.json({ ok: true }); }
    await hydrateEnv();
    if (b.action === 'collect') return NextResponse.json(b.ad_id ? await collectAd(String(b.ad_id)) : await collectContent(String(b.content_id)));
    if (b.action === 'sweep') {
      const r = await sweepPhrases({ offset: Math.max(0, Number(b.offset) || 0), budgetMs: 150_000 });
      const f = r.changed ? await flushExports({ limit: 200 }).catch((e) => ({ errors: [e.message] })) : null;
      return NextResponse.json({ ...r, export_error: (f as any)?.errors?.[0] || null });
    }
    return NextResponse.json({ error: 'action 확인' }, { status: 400 });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }); }
}
