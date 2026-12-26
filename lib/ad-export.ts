import { sbAdmin } from './supabase/server';
import { ask } from './llm';
import { getSettings } from './settings';
import { hydrateEnv } from './secrets';
import { logUsage } from './usage';
import { dbHint } from './ads';
import { checkVersion } from './ad-psych';
import { cleanCopy, copyProblems, trackLink, width, type AdCopy } from './ad-copy';
import { AD_FACTS, cleanSpec } from '@/worker/video/ad-core';

/**
 * 완성 광고 → 유튜브 광고(Google Ads 디맨드젠) · 인스타 광고(Meta).
 * 광고는 항상 '일시중지'로 만든다. 예산 · 타겟 · 켜기는 각 광고 관리자에서 사람이 한다.
 */
const digits = (v?: string) => String(v || '').replace(/\D/g, '');
const GV = 'v25';
const env = (k: string) => String(process.env[k] || '').trim();
export const missing = {
  yt: () => ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'].filter((k) => !env(k)),
  gads: () => ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'GADS_CUSTOMER_ID', 'GADS_DEVELOPER_TOKEN', 'GADS_REFRESH_TOKEN'].filter((k) => !env(k)),
  meta: () => ['META_AD_ACCOUNT_ID', 'META_PAGE_ID', 'META_ADS_TOKEN'].filter((k) => !env(k)),
};

async function googleToken(refresh: string, what: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: env('YT_CLIENT_ID'), client_secret: env('YT_CLIENT_SECRET'), refresh_token: refresh, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(20_000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`${what} 연결이 만료됐습니다 (${j.error_description || j.error || r.status}) → [연결 · 키]에서 다시 연결하세요`);
  return j.access_token as string;
}

// ── 유튜브 · Google Ads ─────────────────────────────────────────────
async function gads(path: string, body: any, token: string) {
  const r = await fetch(`https://googleads.googleapis.com/${GV}/customers/${digits(env('GADS_CUSTOMER_ID'))}/${path}`, {
    method: 'POST', signal: AbortSignal.timeout(60_000), body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'developer-token': env('GADS_DEVELOPER_TOKEN'), ...(digits(env('GADS_LOGIN_CUSTOMER_ID')) ? { 'login-customer-id': digits(env('GADS_LOGIN_CUSTOMER_ID')) } : {}) },
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = (Array.isArray(j) ? j[0] : j)?.error, d = (e?.details || []).flatMap((x: any) => x.errors || []).map((x: any) => x.message).filter(Boolean);
    throw new Error(`Google Ads: ${(d.length ? d.join(' / ') : e?.message || r.status).toString().slice(0, 400)}`);
  }
  return j;
}
async function adGroups() {
  const t = await googleToken(env('GADS_REFRESH_TOKEN'), '구글 광고 계정');
  const j = await gads('googleAds:search', { query: "SELECT campaign.name, campaign.status, ad_group.resource_name, ad_group.name, ad_group.status FROM ad_group WHERE campaign.advertising_channel_type = 'DEMAND_GEN' AND campaign.status != 'REMOVED' AND ad_group.status != 'REMOVED' ORDER BY campaign.name LIMIT 200" }, t);
  return (j.results || []).map((x: any) => ({ id: x.adGroup.resourceName, name: `${x.campaign.name} › ${x.adGroup.name}`, on: x.campaign.status === 'ENABLED' && x.adGroup.status === 'ENABLED' }));
}
async function ytUpload(ad: any, copy: AdCopy) {
  const token = await googleToken(env('YT_REFRESH_TOKEN'), '유튜브 채널');
  const v = await fetch(ad.video_url, { signal: AbortSignal.timeout(90_000) });
  if (!v.ok) throw new Error(`완성 영상을 읽지 못했습니다 (${v.status})`);
  const buf = Buffer.from(await v.arrayBuffer()), plain = (t: string, n: number) => [...t.replace(/[<>]/g, '')].slice(0, n).join('');
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(buf.length) },
    body: JSON.stringify({ snippet: { title: plain(copy.headline1 || ad.name, 95), description: plain([copy.long, copy.desc, copy.link].filter(Boolean).join('\n'), 4000), categoryId: '22', defaultLanguage: 'ko' }, status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false, ...((ad.spec?.scenes || []).some((s: any) => s.media?.ai) ? { containsSyntheticMedia: true } : {}) } }), // AI 로 만든 실사 영상이면 유튜브에 표시
  });
  const loc = init.headers.get('location');
  if (!init.ok || !loc) { const j: any = await init.json().catch(() => ({})); throw new Error(`유튜브 업로드 시작 실패: ${j.error?.message || init.status}`); }
  const up = await fetch(loc, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: buf, signal: AbortSignal.timeout(200_000) });
  const j: any = await up.json().catch(() => ({}));
  if (!up.ok || !j.id) throw new Error(`유튜브 업로드 실패: ${j.error?.message || up.status}`);
  return { video_id: String(j.id), privacy: String(j.status?.privacyStatus || '') };
}
async function googleAd(ad: any, copy: AdCopy, ids: any, group: string, save: (x: any) => Promise<void>) {
  const t = await googleToken(env('GADS_REFRESH_TOKEN'), '구글 광고 계정');
  const asset = async (create: any) => { const j = await gads('assets:mutate', { operations: [{ create }] }, t); return String(j.results?.[0]?.resourceName || ''); };
  if (!ids.asset) await save({ asset: await asset({ name: `${ad.name} ${ids.video_id}`.slice(0, 120), youtubeVideoAsset: { youtubeVideoId: ids.video_id } }) });
  if (!group) return;
  if (ids.logo_url !== copy.logo_url || !ids.logo_asset) {
    const r = await fetch(copy.logo_url, { signal: AbortSignal.timeout(30_000) }), type = r.headers.get('content-type') || '';
    if (!r.ok || !/png|jpe?g|gif/.test(type)) throw new Error('로고는 PNG 또는 JPG 정사각형(128px 이상)이어야 합니다');
    const data = Buffer.from(await r.arrayBuffer()).toString('base64');
    await save({ logo_asset: await asset({ name: `logo ${Date.now()}`, imageAsset: { data } }), logo_url: copy.logo_url });
  }
  const tx = (...x: string[]) => x.filter((v) => v.trim()).map((text) => ({ text: text.trim() }));
  const j = await gads('adGroupAds:mutate', { operations: [{ create: { adGroup: group, status: 'PAUSED', ad: { name: ad.name.slice(0, 120), finalUrls: [trackLink(copy.link, 'youtube', ad.id)], demandGenVideoResponsiveAd: { headlines: tx(copy.headline1, copy.headline2), longHeadlines: tx(copy.long), descriptions: tx(copy.desc), businessName: { text: copy.business.trim() }, videos: [{ asset: ids.asset }], logoImages: [{ asset: ids.logo_asset }] } } } }] }, t);
  await save({ ad_id: String(j.results?.[0]?.resourceName || '') });
}

// ── 인스타 · Meta ───────────────────────────────────────────────────
const act = () => `act_${digits(env('META_AD_ACCOUNT_ID'))}`;
async function meta(path: string, params: Record<string, string>, method: 'GET' | 'POST' = 'POST') {
  const q = new URLSearchParams(params), base = `https://graph.facebook.com/${env('META_ADS_VERSION') || 'v26.0'}/${path}`;
  const r = await fetch(method === 'GET' ? `${base}?${q}` : base, { method, headers: { authorization: `Bearer ${env('META_ADS_TOKEN')}` }, ...(method === 'POST' ? { body: q } : {}), signal: AbortSignal.timeout(90_000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`Meta: ${(j.error?.error_user_msg || j.error?.message || String(r.status)).slice(0, 400)}`);
  return j;
}
async function adSets() {
  const j = await meta(`${act()}/adsets`, { fields: 'id,name,effective_status,campaign{name,objective},targeting', limit: '100' }, 'GET');
  return (j.data || []).filter((x: any) => !['DELETED', 'ARCHIVED'].includes(x.effective_status)).map((x: any) => {
    const p: string[] = x.targeting?.publisher_platforms || [];
    return { id: x.id, name: `${x.campaign?.name || ''} › ${x.name}`, on: x.effective_status === 'ACTIVE', ig: !p.length ? '자동 노출' : p.includes('instagram') ? '인스타 노출' : '인스타 노출 꺼짐' };
  });
}
async function metaAd(ad: any, copy: AdCopy, ids: any, set: string, save: (x: any) => Promise<void>) {
  if (!ids.video_id) { const j = await meta(`${act()}/advideos`, { file_url: ad.video_url, name: ad.name.slice(0, 200) }); await save({ video_id: String(j.id || j.video_id) }); }
  if (!set) return;
  if (!ids.creative_id) {
    for (let i = 0; ; i++) { // Meta 가 영상을 처리할 때까지 (최대 약 3분)
      const s = (await meta(ids.video_id, { fields: 'status' }, 'GET')).status?.video_status;
      if (s === 'ready') break;
      if (s === 'error') { await save({ video_id: null }); throw new Error('Meta 가 영상을 처리하지 못했습니다. 다시 눌러 주세요'); }
      if (i >= 35) throw new Error('Meta 가 아직 영상을 처리하고 있습니다. 몇 분 뒤 다시 누르면 이어서 진행합니다');
      await new Promise((r) => setTimeout(r, 5000));
    }
    const link = trackLink(copy.link, 'instagram', ad.id);
    const j = await meta(`${act()}/adcreatives`, { name: ad.name.slice(0, 200), object_story_spec: JSON.stringify({ page_id: digits(env('META_PAGE_ID')), ...(digits(env('META_IG_USER_ID')) ? { instagram_user_id: digits(env('META_IG_USER_ID')) } : {}), video_data: { video_id: ids.video_id, image_url: ad.thumb_url, title: copy.headline1, message: copy.message, call_to_action: { type: copy.cta, value: { link } } } }) });
    await save({ creative_id: String(j.id) });
  }
  const j = await meta(`${act()}/ads`, { name: ad.name.slice(0, 200), adset_id: set, creative: JSON.stringify({ creative_id: ids.creative_id }), status: 'PAUSED' });
  await save({ ad_id: String(j.id) });
}

// ── 화면에서 쓰는 것 ────────────────────────────────────────────────
export async function exportTargets() {
  await hydrateEnv(true);
  const get = async (miss: string[], f: () => Promise<any[]>) => { if (miss.length) return { ready: false, missing: miss, list: [] }; try { return { ready: true, missing: [], list: await f() }; } catch (e: any) { return { ready: false, missing: [], list: [], error: e.message }; } };
  const [google, m] = await Promise.all([get(missing.gads(), adGroups), get(missing.meta(), adSets)]);
  return { youtube: { ...google, upload: !missing.yt().length }, instagram: m };
}

export async function sendAd(adId: string, platform: 'youtube' | 'instagram', target: { id: string; name: string } | null, by: string) {
  await hydrateEnv(true);
  const db = sbAdmin(), t0 = Date.now();
  const { data: ad, error } = await db.from('ad_projects').select('id, name, status, video_url, thumb_url, ad_copy, spec').eq('id', adId).single();
  if (error || !ad) throw new Error(dbHint(error?.message || '광고 없음'));
  if (ad.status !== 'done' || !ad.video_url) throw new Error('완성된 영상만 보낼 수 있습니다');
  if (!/^https:\/\//.test(ad.video_url)) throw new Error('영상 주소가 외부에서 열리지 않습니다');
  const miss = platform === 'youtube' ? [...missing.yt(), ...(target ? missing.gads() : [])] : missing.meta();
  if (miss.length) throw new Error(`연결이 필요합니다 → [연결 · 키]: ${[...new Set(miss)].join(', ')}`);
  if (target && !(platform === 'youtube' ? /^customers\/\d+\/adGroups\/\d+$/ : /^\d+$/).test(target.id)) throw new Error('광고를 넣을 곳을 다시 골라 주세요');
  const copy = cleanCopy(ad.ad_copy), bad = copyProblems(copy, platform, !!target);
  if (bad.length) throw new Error(bad.join('\n'));
  // 같은 완성본은 기록 하나로 — 중간에 실패해도 이미 올린 영상을 다시 올리지 않음
  await db.from('ad_exports').upsert({ ad_id: adId, platform, video_url: ad.video_url, status: 'failed', created_by: by }, { onConflict: 'ad_id,platform,video_url', ignoreDuplicates: true });
  const { data: ex, error: e1 } = await db.from('ad_exports').select('*').eq('ad_id', adId).eq('platform', platform).eq('video_url', ad.video_url).single();
  if (e1 || !ex) throw new Error(dbHint(e1?.message || '기록 실패'));
  if (ex.ids?.ad_id && target && ex.target?.id === target.id) throw new Error('이 영상은 이미 같은 곳에 광고로 들어가 있습니다');
  const stale = Date.now() - Date.parse(ex.updated_at) > 6 * 60000;
  let q = db.from('ad_exports').update({ status: 'running', error: null, target }).eq('id', ex.id);
  if (!stale) q = q.neq('status', 'running');
  const { data: got } = await q.select('id');
  if (!got?.length) throw new Error('이미 보내고 있습니다');
  const ids: any = { ...(ex.ids || {}) };
  if (ex.target?.id !== target?.id) delete ids.ad_id;
  const sig = JSON.stringify([copy.headline1, copy.message, copy.link, copy.cta]);
  if (platform === 'instagram' && ids.sig !== sig) { delete ids.creative_id; ids.sig = sig; } // 문구를 고쳤으면 소재를 새로
  const save = async (x: any) => { Object.assign(ids, x); const { error: e } = await db.from('ad_exports').update({ ids }).eq('id', ex.id); if (e) throw new Error(e.message); };
  let ok = false;
  try {
    if (platform === 'youtube') {
      if (!ids.video_id) await save(await ytUpload(ad, copy));
      if (!missing.gads().length) await googleAd(ad, copy, ids, target?.id || '', save);
    } else await metaAd(ad, copy, ids, target?.id || '', save);
    ok = true;
    const warn = platform === 'youtube' && ids.privacy === 'private' ? '유튜브가 영상을 비공개로 잠갔습니다. 유튜브 스튜디오에서 일부 공개로 바꿔야 광고에 쓸 수 있습니다' : null;
    await db.from('ad_exports').update({ status: 'done', error: warn }).eq('id', ex.id);
    return { ids, warn };
  } catch (e: any) {
    await db.from('ad_exports').update({ status: 'failed', error: String(e.message).slice(0, 500) }).eq('id', ex.id);
    throw e;
  } finally { await logUsage([{ kind: 'upload', platform, model: platform === 'youtube' ? 'google-ads' : 'marketing-api', price_key: 'api', units: 1, unit: '회', ok, ms: Date.now() - t0 }], { task: 'ad_export', refTable: 'ad_projects', refId: adId, by }); }
}

/** 광고 문구 쓰기 — 사실은 광고 대사 안에서만 */
export async function writeCopy(adId: string, by: string) {
  await hydrateEnv(true);
  const db = sbAdmin();
  const { data: ad, error } = await db.from('ad_projects').select('name, target, spec, psych, ad_copy').eq('id', adId).single();
  if (error || !ad) throw new Error(dbHint(error?.message || '광고 없음'));
  const spec = cleanSpec(ad.spec), s = await getSettings(), old = cleanCopy(ad.ad_copy);
  const prompt = `## 광고 영상
세부 타겟: ${ad.target || '연 매출 4억 이상 중소기업 대표'}
제목: ${spec.title.map((t) => t.t).join(' / ')}
대사: ${spec.scenes.map((x) => x.narration).join(' ')}
회사 사실: ${AD_FACTS}

## 쓸 것 (한글 기준 글자 수, 공백 포함)
- headline1: 15자 이내. 타겟의 상황이나 질문
- headline2: 20자 이내. headline1 과 다른 각도
- long: 42자 이내. 무엇을 알 수 있는지
- desc: 42자 이내. 상담 신청으로 이어지는 설명
- message: 인스타 본문 3~4문장, 200자 이내. 첫 문장은 타겟의 상황. 마지막에 "민간 상담 연결 플랫폼이며, 지원 여부는 심사로 결정됩니다" 포함. 해시태그 · 이모지 없음

규칙: 위 광고에 없는 숫자 · 혜택을 만들지 않고, 승인 · 한도를 보장하지 않으며, 정부기관이나 언론사처럼 보이게 쓰지 않습니다. 느낌표를 쓰지 않습니다.
JSON: { "headline1": "", "headline2": "", "long": "", "desc": "", "message": "" }`;
  const r = (await ask<any>({ system: '당신은 한국 중소기업 대표를 상대로 광고 문구를 쓰는 카피라이터입니다. 짧고 분명한 존댓말로 씁니다.', prompt, maxTokens: 2000, chain: (s as any).llm_chain, task: 'ad_copy', meta: { refTable: 'ad_projects', refId: adId, by } })).data;
  const copy = cleanCopy({ ...old, headline1: r.headline1, headline2: r.headline2, long: r.long, desc: r.desc, message: r.message, business: old.business || spec.logo.t });
  if (width(copy.headline2) > 40) copy.headline2 = '';
  await db.from('ad_projects').update({ ad_copy: copy }).eq('id', adId);
  return { copy, checks: checkVersion([copy.headline1, copy.headline2, copy.long, copy.desc, copy.message], spec) };
}
