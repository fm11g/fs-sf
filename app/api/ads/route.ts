import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { hydrateEnv } from '@/lib/secrets';
import { getSettings } from '@/lib/settings';
import { logUsage } from '@/lib/usage';
import { checkRun, dbHint, reapAds, requestRender } from '@/lib/ads';
import { cancelBlocking, cancelRun } from '@/lib/stop';
import { synth, ttsReady } from '@/worker/video/tts-core';
import { ANCHOR_VOICE, cleanSpec, DEFAULT_AD, voiceFp } from '@/worker/video/ad-core';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const EXT: Record<string, string[]> = { image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'], video: ['mp4', 'mov', 'webm', 'm4v'], audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] };
const kindOf = (name: string) => { const e = name.split('.').pop()!.toLowerCase(); return Object.keys(EXT).find((k) => EXT[k].includes(e)); };
const bad = (m: string, status = 400) => NextResponse.json({ error: dbHint(m) }, { status });
const defaultVoice = async () => { const v = ((await getSettings().catch(() => ({}))) as any).ad_voice; return v?.voice_id ? cleanSpec({ voice: v }).voice : ANCHOR_VOICE; };
const LIST = 'id, name, parent_id, variant_no, target, status, progress, error, video_url, thumb_url, total_sec, variants_state, updated_at';
const esc = (q: string) => q.replace(/[%_,()\\."]/g, ' ').trim().slice(0, 40);

/**
 *  (없음)            원본 광고 목록
 *  ?id=              광고 하나 + 만든 버전들
 *  ?media=video|image|audio &src=ads|factory|done &q= &before=   보관함
 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'ads', 'view');
  if (g.deny) return g.deny;
  const sp = req.nextUrl.searchParams, db = sbAdmin();
  const kind = sp.get('media');
  if (kind) {
    if (!EXT[kind]) return bad('media?');
    const src = sp.get('src') || 'ads', q = esc(sp.get('q') || ''), before = sp.get('before'), N = 48;
    const like = (sel: any, cols: string[]) => (q ? sel.or(cols.map((c) => `${c}.ilike.%${q}%`).join(',')) : sel);
    if (src === 'factory') { // 공장 콘텐츠에 올렸거나 만든 자료
      let s = like(db.from('content_assets').select('id, kind, url, name, note, duration, created_at, contents(topic)').eq('kind', kind), ['name', 'note']).order('created_at', { ascending: false }).limit(N);
      if (before) s = s.lt('created_at', before);
      const { data, error } = await s;
      if (error) return bad(error.message, 500);
      return NextResponse.json({ items: (data || []).map((x: any) => ({ ...x, contents: undefined, name: x.name || x.contents?.topic, note: x.note || x.contents?.topic })), more: data?.length === N ? data[N - 1].created_at : null });
    }
    if (src === 'done') { // 완성된 숏폼
      let s = like(db.from('contents').select('id, topic, video_url, created_at').not('video_url', 'is', null), ['topic']).order('created_at', { ascending: false }).limit(N);
      if (before) s = s.lt('created_at', before);
      const { data, error } = await s;
      if (error) return bad(error.message, 500);
      return NextResponse.json({ items: (data || []).map((x: any) => ({ id: x.id, kind: 'video', url: x.video_url, name: x.topic, created_at: x.created_at })), more: data?.length === N ? data[N - 1].created_at : null });
    }
    let s = like(db.from('ad_media').select('*').eq('kind', kind), ['name', 'note']).order('created_at', { ascending: false }).limit(N);
    if (before) s = s.lt('created_at', before);
    const { data, error } = await s;
    if (error) return bad(error.message, 500);
    return NextResponse.json({ items: data, more: data?.length === N ? data[N - 1].created_at : null });
  }
  await reapAds().catch(() => {});
  const id = sp.get('id');
  if (id) {
    const [{ data: ad, error }, { data: kids }] = await Promise.all([
      db.from('ad_projects').select('*').eq('id', id).maybeSingle(),
      db.from('ad_projects').select(`${LIST}, psych, batch, created_at`).eq('parent_id', id).order('created_at', { ascending: false }).order('variant_no').limit(50),
    ]);
    if (error) return bad(error.message, 500);
    if (!ad) return bad('광고를 찾을 수 없습니다', 404);
    await hydrateEnv();
    const github = await checkRun(ad).catch(() => null);
    return NextResponse.json({ github, ad: { ...ad, spec: cleanSpec(ad.spec) }, variants: kids || [], fish: ttsReady('fish', process.env), default_voice: await defaultVoice(), claude: !!process.env.ANTHROPIC_API_KEY, gemini: String(process.env.GEMINI_API_KEY || '').length > 9, flow_res: String(((await getSettings().catch(() => ({}))) as any).flow_resolution || '720p') });
  }
  const { data, error } = await db.from('ad_projects').select(LIST).is('parent_id', null).order('updated_at', { ascending: false }).limit(100);
  if (error) return bad(error.message, 500);
  const { data: kids } = await db.from('ad_projects').select('parent_id, status').not('parent_id', 'is', null).limit(1000);
  return NextResponse.json({ items: (data || []).map((a: any) => { const k = (kids || []).filter((x: any) => x.parent_id === a.id); return { ...a, versions: k.length, versions_done: k.filter((x: any) => x.status === 'done').length }; }) });
}

/** { action: create | save | duplicate | delete | render | cancel | tts | upload_url | media_add | media_note | media_delete } */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'ads', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  const db = sbAdmin(), by = g.me.email, id = String(b.id || '');
  try {
    switch (b.action) {
      case 'create': {
        const { data, error } = await db.from('ad_projects').insert({ name: String(b.name || '새 광고').slice(0, 80), spec: { ...DEFAULT_AD, voice: await defaultVoice() }, created_by: by }).select('id').single();
        if (error) throw new Error(error.message);
        return NextResponse.json({ id: data.id });
      }
      case 'voice_default': { // 지금 목소리를 새 광고의 기본으로
        const voice = cleanSpec({ voice: b.voice || {} }).voice;
        if (!voice.voice_id) return bad('목소리를 먼저 고르세요');
        const { data: st } = await db.from('settings').select('value').eq('id', 1).single();
        const { error } = await db.from('settings').update({ value: { ...(st?.value || {}), ad_voice: voice } }).eq('id', 1);
        if (error) throw new Error(error.message);
        return NextResponse.json({ voice });
      }
      case 'duplicate': {
        const { data: a } = await db.from('ad_projects').select('name, spec, auto_variants').eq('id', id).single();
        if (!a) return bad('광고 없음', 404);
        const { data, error } = await db.from('ad_projects').insert({ name: `${a.name} 복사`.slice(0, 80), spec: cleanSpec(a.spec), created_by: by }).select('id').single();
        if (error) throw new Error(error.message);
        return NextResponse.json({ id: data.id });
      }
      case 'save': {
        const patch: any = {};
        if (b.spec) patch.spec = cleanSpec(b.spec);
        if (b.name != null) patch.name = String(b.name).trim().slice(0, 80) || '새 광고';
        if (b.auto_variants != null) patch.auto_variants = !!b.auto_variants;
        if (!Object.keys(patch).length) return bad('저장할 내용이 없습니다');
        const { error } = await db.from('ad_projects').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      case 'delete': {
        const { data: rows } = await db.from('ad_projects').select('id, status').or(`id.eq.${id.replace(/[^\w-]/g, '')},parent_id.eq.${id.replace(/[^\w-]/g, '')}`);
        if ((rows || []).some((r: any) => ['queued', 'rendering'].includes(r.status))) return bad('만드는 중인 영상이 있습니다. 먼저 중지하세요', 409);
        for (const r of rows || []) {
          const { data: fs } = await db.storage.from('media').list(`ads/${r.id}`, { limit: 200 });
          // 복제한 광고 · 버전이 같은 음성 파일을 쓸 수 있어 음성은 남기고 영상 · 정지 화면만 지움
          const del = (fs || []).map((f: any) => f.name).filter((n: string) => !n.startsWith('voice-')).map((n: string) => `ads/${r.id}/${n}`);
          if (del.length) await db.storage.from('media').remove(del);
        }
        const { error } = await db.from('ad_projects').delete().eq('id', id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      case 'render': return NextResponse.json({ ok: true, job: await requestRender(id) });
      case 'unblock': { // 새 렌더를 막고 있는 이전 실행 취소
        const { data: a } = await db.from('ad_projects').select('progress').eq('id', id).single();
        const r = await cancelBlocking(`ad_${id}`, String((a?.progress as any)?.job || ''));
        if (r.error) return bad(r.error);
        return NextResponse.json(r);
      }
      case 'cancel': {
        const { data: a } = await db.from('ad_projects').select('status, progress').eq('id', id).single();
        if (!a || !['queued', 'rendering'].includes(a.status)) return bad('진행 중인 작업이 없습니다', 409);
        await db.from('ad_projects').update({ cancel_requested_at: new Date().toISOString(), status: 'failed', error: '사용자가 중지함' }).eq('id', id);
        await cancelRun(a.progress as any).catch(() => {});
        return NextResponse.json({ ok: true });
      }
      case 'tts': { // 장면 하나 음성 (편집기에서 바로 듣기). 저장은 편집기가 spec 으로
        await hydrateEnv(true);
        const text = String(b.text || '').trim().slice(0, 600), voice = cleanSpec({ voice: b.voice || {} }).voice;
        if (!text) return bad('대사가 비어 있습니다');
        const t0 = Date.now(), r = await synth('fish', text, voice, process.env, 50_000), fp = voiceFp(text, voice);
        const path = `ads/${id.replace(/[^\w-]/g, '')}/voice-${String(b.scene || 's').replace(/[^\w-]/g, '')}-${fp}.${r.ext}`;
        const { error } = await db.storage.from('media').upload(path, r.buf, { contentType: r.mime, upsert: true });
        if (error) throw new Error(`음성 저장 실패: ${error.message}`);
        await logUsage([{ kind: 'tts', platform: 'fish', model: r.model, price_key: r.priceKey, units: text.length, unit: r.unitKind, ms: Date.now() - t0 }], { task: 'tts', refTable: 'ad_projects', refId: id, by });
        return NextResponse.json({ url: `${db.storage.from('media').getPublicUrl(path).data.publicUrl}?v=${Date.now().toString(36)}`, fp });
      }
      case 'upload_url': {
        const name = String(b.filename || ''), kind = kindOf(name);
        if (!kind) return bad('사진(jpg·png·webp·gif·svg), 영상(mp4·mov·webm), 음성(mp3·wav·m4a·ogg)만 올릴 수 있습니다');
        if (Number(b.size) > 200 * 1048576) return bad('200MB 이하만 올릴 수 있습니다');
        const path = `ads/library/${Date.now().toString(36)}-${randomUUID().slice(0, 6)}.${name.split('.').pop()!.toLowerCase()}`;
        const { data, error } = await db.storage.from('media').createSignedUploadUrl(path);
        if (error) throw new Error(`업로드 주소 발급 실패: ${error.message}`);
        return NextResponse.json({ path, token: data.token, kind });
      }
      case 'media_add': {
        const path = String(b.path || ''), kind = kindOf(path);
        if (!/^ads\/library\/[\w.-]+$/.test(path) || !kind) return bad('잘못된 경로');
        const n = (v: any) => Number(v) || null;
        const { data, error } = await db.from('ad_media').insert({ kind, path, url: db.storage.from('media').getPublicUrl(path).data.publicUrl, name: String(b.name || '').slice(0, 200) || null, note: String(b.note || '').slice(0, 300) || null, mime: String(b.mime || '').slice(0, 80) || null, size: n(b.size), width: n(b.width), height: n(b.height), duration: n(b.duration), created_by: by }).select('*').single();
        if (error) throw new Error(error.message);
        return NextResponse.json({ item: data });
      }
      case 'media_note': {
        const { error } = await db.from('ad_media').update({ note: String(b.note || '').trim().slice(0, 300) || null }).eq('id', Number(b.id));
        if (error) throw new Error(error.message);
        return NextResponse.json({ ok: true });
      }
      case 'media_delete': {
        const { data: m } = await db.from('ad_media').select('path, url').eq('id', Number(b.id)).single();
        if (!m) return bad('파일 없음', 404);
        const { data: all } = await db.from('ad_projects').select('name, spec').limit(1000);
        const used = (all || []).filter((a: any) => JSON.stringify(a.spec).includes(m.url));
        if (used.length) return bad(`광고 ${used.length}개에서 쓰고 있어 지울 수 없습니다 (${used[0].name})`, 409);
        await db.storage.from('media').remove([m.path]);
        await db.from('ad_media').delete().eq('id', Number(b.id));
        return NextResponse.json({ ok: true });
      }
      default: return bad('action?');
    }
  } catch (e: any) { return bad(e.message, 400); }
}
