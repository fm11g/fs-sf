import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { dbHint } from '@/lib/ads';
import { extractScript, rewriteScript } from '@/lib/ad-script';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** { action: 'extract', id, path, name } 소리 → 대본 · { action: 'rewrite', id, text } 우리 광고로 바꿔 쓰기 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'ads', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'extract') return NextResponse.json({ ref: await extractScript(String(b.id), String(b.path || ''), String(b.name || ''), g.me.email) });
    if (b.action === 'save') { // 고친 대본 보관
      const { data } = await sbAdmin().from('ad_projects').select('ref_script').eq('id', String(b.id)).single();
      const { error } = await sbAdmin().from('ad_projects').update({ ref_script: { ...(data?.ref_script || {}), text: String(b.text || '').slice(0, 8000) } }).eq('id', String(b.id));
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }
    if (b.action === 'rewrite') {
      const text = String(b.text || '').trim();
      if (text.replace(/\s/g, '').length < 20) throw new Error('대본이 너무 짧습니다');
      return NextResponse.json(await rewriteScript(String(b.id), text, g.me.email));
    }
    return NextResponse.json({ error: 'action?' }, { status: 400 });
  } catch (e: any) { return NextResponse.json({ error: dbHint(e.message) }, { status: 400 }); }
}
