import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { can, canStep } from '@/lib/perms';
import { getSettings } from '@/lib/settings';
import { countFor, ensurePostImages, pickSections, postImageMode, sectionsOf, type InlineImage } from '@/lib/post-images';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });

/**
 * 정보글 문단 이미지
 *  GET                                   → 현재 이미지 · 개수 · 들어갈 소제목
 *  POST { action:'make', count?, force? } → 모자란 것 생성 (force: 전부 다시)
 *  POST { action:'redo', section }        → 그 문단만 다시
 *  POST { action:'remove', section }      → 빼기 (개수 1 줄임)
 *  POST { action:'alt', section, alt }    → 대체텍스트 수정
 */
async function state(id: string) {
  const s: any = await getSettings();
  const { data: c } = await sbAdmin().from('contents').select('id, post').eq('id', id).single();
  if (!c?.post?.body_markdown) return null;
  const n = countFor(c, s);
  return {
    c, s,
    out: {
      mode: postImageMode(s), count: n, default: Number(s.post_images ?? 3),
      images: (c.post.inline_images || []) as InlineImage[],
      sections: sectionsOf(c.post.body_markdown).map((x) => x.heading),
      targets: pickSections(c.post.body_markdown, n).map((x) => x.heading),
    },
  };
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  const st = await state(params.id);
  if (!st) return bad('정보글 산출물이 없습니다', 404);
  return NextResponse.json(st.out);
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  if (!(canStep(g.me, 'post', 'work') || can(g.me, 'board', 'work'))) return bad('정보글 단계 작업 권한이 필요합니다', 403);
  const b = await req.json().catch(() => ({}));
  const st = await state(params.id);
  if (!st) return bad('정보글 산출물이 없습니다', 404);
  const db = sbAdmin();
  try {
    if (b.action === 'make') {
      const r = await ensurePostImages(params.id, st.s, { count: b.count != null ? Number(b.count) : undefined, force: !!b.force, by: g.me.email });
      return NextResponse.json({ ...r, ...(await state(params.id))!.out });
    }
    if (b.action === 'redo') {
      const r = await ensurePostImages(params.id, st.s, { only: String(b.section || ''), by: g.me.email });
      return NextResponse.json({ ...r, ...(await state(params.id))!.out });
    }
    if (b.action === 'remove' || b.action === 'alt') {
      const list = (st.c.post.inline_images || []) as InlineImage[];
      const next = b.action === 'remove' ? list.filter((x) => x.section !== b.section) : list.map((x) => (x.section === b.section ? { ...x, alt: String(b.alt || '').slice(0, 90) } : x));
      const post = { ...st.c.post, inline_images: next, ...(b.action === 'remove' ? { inline_count: next.length } : {}) };
      await db.from('contents').update({ post }).eq('id', params.id);
      const gone = list.find((x) => x.section === b.section);
      if (b.action === 'remove' && gone?.path) db.storage.from('media').remove([gone.path]).then(() => {}, () => {});
      return NextResponse.json((await state(params.id))!.out);
    }
    return bad('action?');
  } catch (e: any) {
    return bad(e.message || String(e), 500);
  }
}
