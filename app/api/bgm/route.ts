import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { MOODS } from '@/lib/bgm';

export const dynamic = 'force-dynamic';


/** 작업대·편집기의 BGM 목록 (?all=1 이면 꺼진 곡까지 — 설정 화면) */
export async function GET(req: NextRequest) {
  const all = req.nextUrl.searchParams.get('all') === '1';
  const g = await guard(req, all ? 'settings' : 'board');
  if (g.deny) return g.deny;
  const db = sbAdmin();
  let q = db.from('bgm_tracks').select('*').order('created_at', { ascending: false });
  if (!all) q = q.eq('active', true);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // 곡마다 몇 편에 지정됐는지 (삭제 전 확인용)
  const { data: used } = await db.from('contents').select('bgm_id').not('bgm_id', 'is', null);
  const cnt: Record<string, number> = {};
  for (const r of used || []) cnt[r.bgm_id] = (cnt[r.bgm_id] || 0) + 1;
  return NextResponse.json({ tracks: (data || []).map((t: any) => ({ ...t, used: cnt[t.id] || 0 })), moods: MOODS });
}

/**
 * 설정 > BGM 라이브러리
 *  { action: 'add', title, mood, url, path?, volume? }      업로드한 파일 등록
 *  { action: 'update', id, title?, mood?, volume?, active?, note? }
 *  { action: 'delete', id }                                   목록 · 저장소 파일 모두 삭제 (지정된 콘텐츠는 자동 선택으로 돌아감)
 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'settings', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  const db = sbAdmin();
  const vol = (v: any) => (v === '' || v == null ? null : Math.max(0, Math.min(0.5, Number(v))));
  const mood = (m: any) => (MOODS[m] ? m : 'hopeful');
  const strip = async (row: any, patch: any) => {
    // volume · note 컬럼이 없으면(020 미실행) 그 칸만 빼고 다시
    let r = await row(patch);
    if (r.error && /volume|note|updated_at/.test(r.error.message)) { const { volume, note, updated_at, ...rest } = patch; r = await row(rest); }
    return r;
  };
  if (b.action === 'add') {
    if (!b.url) return NextResponse.json({ error: 'url 필요' }, { status: 400 });
    const r = await strip((p: any) => db.from('bgm_tracks').insert(p).select().single(), { title: String(b.title || '제목 없음').slice(0, 80), mood: mood(b.mood), url: b.url, volume: vol(b.volume) });
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
    return NextResponse.json({ ok: true, track: r.data });
  }
  if (b.action === 'update') {
    const patch: any = { updated_at: new Date().toISOString() };
    if (b.title != null) { const t = String(b.title).trim(); if (!t) return NextResponse.json({ error: '곡 이름을 입력하세요' }, { status: 400 }); patch.title = t.slice(0, 80); }
    if (b.mood != null) patch.mood = mood(b.mood);
    if ('volume' in b) patch.volume = vol(b.volume);
    if (b.active != null) patch.active = !!b.active;
    if (b.note != null) patch.note = String(b.note).slice(0, 200);
    const r = await strip((p: any) => db.from('bgm_tracks').update(p).eq('id', b.id).select().single(), patch);
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 });
    return NextResponse.json({ ok: true, track: r.data });
  }
  if (b.action === 'delete') {
    const { data: t } = await db.from('bgm_tracks').select('url').eq('id', b.id).single();
    await db.from('contents').update({ bgm_id: null }).eq('bgm_id', b.id);
    const { error } = await db.from('bgm_tracks').delete().eq('id', b.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    // 저장소 파일도 지움 (공개 주소 → media 버킷 경로)
    const m = String(t?.url || '').split('?')[0].match(/\/object\/public\/media\/(.+)$/);
    if (m) await db.storage.from('media').remove([decodeURIComponent(m[1])]).catch(() => {});
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'unknown action' }, { status: 400 });
}
