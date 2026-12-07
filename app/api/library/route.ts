import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * 보관함 — 모든 콘텐츠에서 만든 자료를 다시 불러오기
 *  ?type=video   영상 전체 (Flow · Gemini 생성 영상 우선 표시 · flow=1 이면 Flow 만)
 *  ?type=image   이미지 자료 (장면 자료 · 피드백 첨부 · 썸네일 제외)
 *  ?type=thumb   만들었던 업로드 썸네일 전부 (썸네일 카드 · 화면 캡처 · 고른 정지 화면)
 *  &q=검색어(이름 · 메모 · 콘텐츠 주제) &before=created_at(더 보기) &limit=60
 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  const u = new URL(req.url);
  const type = u.searchParams.get('type') || 'video';
  const q = (u.searchParams.get('q') || '').trim().slice(0, 40);
  const before = u.searchParams.get('before');
  const limit = Math.min(120, Math.max(10, Number(u.searchParams.get('limit')) || 60));
  const db = sbAdmin();

  let sel = db.from('content_assets').select('id, content_id, kind, url, name, note, duration, width, height, size, created_at, contents(topic, slug)').order('created_at', { ascending: false }).limit(limit);
  if (type === 'video') sel = sel.eq('kind', 'video');
  else sel = sel.eq('kind', 'image');
  if (type === 'thumb') sel = sel.ilike('note', '업로드 썸네일%');
  if (type === 'image') sel = sel.not('note', 'ilike', '업로드 썸네일%');
  if (type === 'video' && u.searchParams.get('flow') === '1') sel = sel.ilike('note', 'Flow%');
  if (before) sel = sel.lt('created_at', before);
  if (q) sel = sel.or(`name.ilike.%${q.replace(/[%,()]/g, '')}%,note.ilike.%${q.replace(/[%,()]/g, '')}%`);
  const { data, error } = await sel;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let items = (data || []).map((a: any) => ({
    id: a.id, content_id: a.content_id, kind: a.kind, url: a.url, name: a.name, note: a.note, duration: a.duration, created_at: a.created_at,
    topic: a.contents?.topic || '', slug: a.contents?.slug || '', flow: /^Flow/.test(a.note || ''),
  }));

  // 썸네일: 첨부로 올리지 않고 '정지 화면 그대로' 고른 것도 콘텐츠 design.thumb 에서 모음
  if (type === 'thumb' && !before) {
    const { data: cs } = await db.from('contents').select('id, topic, slug, design, updated_at').not('design->thumb', 'is', null).order('updated_at', { ascending: false }).limit(200);
    const have = new Set(items.map((x) => x.url));
    for (const c of cs || []) {
      const t = (c as any).design?.thumb;
      if (!t?.url || have.has(t.url)) continue;
      if (q && !String(c.topic || '').includes(q) && !String(t.title || '').includes(q)) continue;
      items.push({ id: -items.length - 1, content_id: c.id, kind: 'image', url: t.url, name: t.title || '썸네일', note: `업로드 썸네일 · ${t.source}`, duration: null, created_at: t.at || (c as any).updated_at, topic: c.topic || '', slug: c.slug || '', flow: false });
    }
    items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }
  if (q && !items.length) {
    // 주제로도 찾기
    const { data: cs } = await db.from('contents').select('id').ilike('topic', `%${q.replace(/[%]/g, '')}%`).limit(50);
    const ids = (cs || []).map((c: any) => c.id);
    if (ids.length) {
      let s2 = db.from('content_assets').select('id, content_id, kind, url, name, note, duration, created_at, contents(topic, slug)').in('content_id', ids).order('created_at', { ascending: false }).limit(limit);
      s2 = type === 'video' ? s2.eq('kind', 'video') : s2.eq('kind', 'image');
      if (type === 'thumb') s2 = s2.ilike('note', '업로드 썸네일%');
      const { data: d2 } = await s2;
      items = (d2 || []).map((a: any) => ({ id: a.id, content_id: a.content_id, kind: a.kind, url: a.url, name: a.name, note: a.note, duration: a.duration, created_at: a.created_at, topic: a.contents?.topic || '', slug: a.contents?.slug || '', flow: /^Flow/.test(a.note || '') }));
    }
  }
  return NextResponse.json({ items, more: (data || []).length === limit ? data![data!.length - 1].created_at : null });
}
