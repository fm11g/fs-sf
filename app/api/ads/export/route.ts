import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { dbHint } from '@/lib/ads';
import { cleanCopy } from '@/lib/ad-copy';
import { exportTargets, sendAd, writeCopy } from '@/lib/ad-export';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const fail = (e: any) => NextResponse.json({ error: dbHint(e.message) }, { status: 400 });

/** ?ids=a,b 광고별 문구 · 보낸 기록 / ?targets=1 넣을 수 있는 광고 그룹 · 광고 세트 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'ads', 'view');
  if (g.deny) return g.deny;
  try {
    if (req.nextUrl.searchParams.get('targets')) return NextResponse.json(await exportTargets());
    const ids = (req.nextUrl.searchParams.get('ids') || '').split(',').filter((x) => /^[\w-]{36}$/.test(x)).slice(0, 60), db = sbAdmin();
    if (!ids.length) return NextResponse.json({ ads: [], exports: [] });
    const [a, x] = await Promise.all([db.from('ad_projects').select('id, ad_copy').in('id', ids), db.from('ad_exports').select('*').in('ad_id', ids).order('updated_at', { ascending: false })]);
    if (a.error || x.error) throw new Error((a.error || x.error)!.message);
    return NextResponse.json({ ads: (a.data || []).map((r: any) => ({ id: r.id, copy: r.ad_copy ? cleanCopy(r.ad_copy) : null })), exports: x.data });
  } catch (e: any) { return fail(e); }
}

/** { action: 'copy', id } AI 문구 · { action: 'save_copy', id, copy } · { action: 'send', id, platform, target } 일시중지 상태로 광고 만들기 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'ads', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({})), id = String(b.id || '');
  try {
    if (b.action === 'copy') return NextResponse.json(await writeCopy(id, g.me.email));
    if (b.action === 'save_copy') {
      const { error } = await sbAdmin().from('ad_projects').update({ ad_copy: cleanCopy(b.copy) }).eq('id', id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    if (b.action === 'send') {
      if (b.platform !== 'youtube' && b.platform !== 'instagram') throw new Error('platform?');
      return NextResponse.json({ ok: true, ...(await sendAd(id, b.platform, b.target?.id ? { id: String(b.target.id), name: String(b.target.name || '').slice(0, 200) } : null, g.me.email)) });
    }
    return NextResponse.json({ error: 'action?' }, { status: 400 });
  } catch (e: any) { return fail(e); }
}
