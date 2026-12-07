import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { can, canStep } from '@/lib/perms';
import { ytSetThumbnail, type ThumbChoice } from '@/worker/video/thumb-core';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;
const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const SOURCES = ['still', 'frame', 'upload', 'cover'];

/**
 * 업로드 썸네일 결정
 *  { action:'set', url, source, yt?, ig?, frame_sec?, title? }  → design.thumb + thumbnail_url (인스타 cover_url · 정보글 대표와 별개)
 *  { action:'channels', yt, ig }                                → 채널별 적용 여부만
 *  { action:'clear' }                                           → 자동(유튜브 자동 · 인스타 첫 정지 화면)
 *  { action:'apply_youtube' }                                   → 이미 올린 유튜브 영상에 지금 썸네일 적용
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  if (!(canStep(g.me, 'publish', 'work') || canStep(g.me, 'render', 'work') || can(g.me, 'board', 'work'))) return bad('게시·렌더 단계 작업 권한이 필요합니다', 403);
  const b = await req.json().catch(() => ({}));
  const db = sbAdmin();
  const { data: c } = await db.from('contents').select('id, design, images, thumbnail_url, youtube_id').eq('id', params.id).single();
  if (!c) return bad('콘텐츠 없음', 404);
  const design: any = { ...(c.design || {}) };
  try {
    if (b.action === 'set') {
      const url = String(b.url || '');
      if (!/^https:\/\//.test(url)) return bad('이미지 주소가 올바르지 않습니다');
      const t: ThumbChoice = { url, source: SOURCES.includes(b.source) ? b.source : 'upload', at: new Date().toISOString(), by: g.me.email, yt: b.yt !== false, ig: b.ig !== false, ...(b.frame_sec != null ? { frame_sec: Number(b.frame_sec) } : {}), ...(b.title ? { title: String(b.title).slice(0, 80) } : {}) };
      design.thumb = t;
      await db.from('contents').update({ design, thumbnail_url: url }).eq('id', c.id);
      return NextResponse.json({ thumb: t });
    }
    if (b.action === 'channels') {
      if (!design.thumb) return bad('먼저 썸네일을 고르세요');
      design.thumb = { ...design.thumb, yt: b.yt !== false, ig: b.ig !== false };
      await db.from('contents').update({ design }).eq('id', c.id);
      return NextResponse.json({ thumb: design.thumb });
    }
    if (b.action === 'clear') {
      delete design.thumb;
      await db.from('contents').update({ design, thumbnail_url: (c.images as any)?.[0]?.url ?? null }).eq('id', c.id);
      return NextResponse.json({ thumb: null });
    }
    if (b.action === 'apply_youtube') {
      if (!c.youtube_id) return bad('아직 유튜브에 올리지 않았습니다 — 게시할 때 자동으로 적용됩니다');
      if (!design.thumb?.url) return bad('먼저 썸네일을 고르세요');
      const need = ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'].filter((k) => !process.env[k]);
      if (need.length) return bad(`유튜브 연결 값이 없습니다: ${need.join(', ')}`);
      const r = await ytSetThumbnail({ clientId: process.env.YT_CLIENT_ID!, clientSecret: process.env.YT_CLIENT_SECRET!, refreshToken: process.env.YT_REFRESH_TOKEN!, videoId: c.youtube_id, imageUrl: design.thumb.url });
      design.thumb = { ...design.thumb, yt_applied_at: new Date().toISOString(), yt_error: undefined };
      await db.from('contents').update({ design }).eq('id', c.id);
      return NextResponse.json(r);
    }
    return bad('action?');
  } catch (e: any) {
    return bad(e.message || String(e), 500);
  }
}
