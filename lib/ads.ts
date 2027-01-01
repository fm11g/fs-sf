import { phrasesFor } from './phrases';
import { sbAdmin } from './supabase/server';
import { dispatch, oldWorker } from './github';
import { ask } from './llm';
import { getSettings } from './settings';
import { hydrateEnv, normRepo } from './secrets';
import { limitsOf } from './limits';
import { cancelBlocking, ghRunInfo } from './stop';
import { ttsReady } from '@/worker/video/tts-core';
import { AD_FACTS, adSec, AD_MAX_SEC, cleanSpec, clone, needsVoice, speechSec, type AdMedia, type AdScene, type AdSpec } from '@/worker/video/ad-core';
import { AXES, checkVersion, PSYCH, psychName, specText } from './ad-psych';

/** 광고 제작 서버 로직 — 렌더 요청 · 자동 정지 · 구매심리 5버전 */
const now = () => new Date().toISOString();
export const dbHint = (m: string) => (/ad_(projects|media|exports)|ref_script|ad_copy|'auto'/.test(m) && /relation|does not exist|schema cache|find the (table|')/i.test(m) ? 'DB 업데이트 필요 — supabase/migrations 의 023_ads.sql 과 024_ads_script_export.sql 을 차례로 Supabase SQL Editor 에서 실행하세요' : m);

/** 전부 자동 만들기 옵션. script: 참고 대본(ref) · 설명만(brief) · 지금 대본(keep) / video: 사진 · 영상 장면 전부(all) · 빈 장면만(empty) · 안 만듦(off) */
export type AdAuto = { state: 'queued' | 'done' | 'held'; script: 'ref' | 'brief' | 'keep'; video: 'all' | 'empty' | 'off'; hook: boolean; brief: string };
const geminiReady = () => String(process.env.GEMINI_API_KEY || '').length > 9;

/** 렌더를 막는 문제 목록 */
export function renderProblems(spec: AdSpec, auto?: AdAuto | null): string[] {
  const out: string[] = [];
  if (spec.scenes.some((s) => needsVoice(s, spec.voice)) && !ttsReady('fish', process.env)) out.push('Fish Audio 키가 없습니다 → [연결 · 키] > AI 목소리');
  if (!process.env.GITHUB_REPO || !process.env.GITHUB_TOKEN) out.push('GitHub 저장소 · 토큰이 없습니다 → [연결 · 키] > 워커(GitHub)');
  if (!process.env.SITE_URL) out.push('사이트 주소(SITE_URL)가 없습니다 → [연결 · 키]');
  const empty = spec.scenes.map((s, i) => (s.type === 'media' && !s.media?.url && s.flow?.status !== 'queued' ? i + 1 : 0)).filter(Boolean);
  if (((auto && auto.video !== 'off') || spec.scenes.some((s) => s.flow?.status === 'queued')) && !geminiReady()) out.push('AI 영상용 Gemini 키가 없습니다 → [연결 · 키] > GEMINI_API_KEY');
  if (empty.length && !(auto && auto.video !== 'off')) out.push(`${empty.join(', ')}번 장면에 사진이나 영상이 없습니다`);
  if (adSec(spec) > AD_MAX_SEC) out.push(`길이가 ${Math.round(adSec(spec))}초입니다 (최대 ${AD_MAX_SEC}초)`);
  return out;
}

/** 렌더 요청 — GitHub Actions 워커(ad_render) */
export async function requestRender(id: string, auto?: AdAuto) {
  await hydrateEnv(true);
  const db = sbAdmin();
  const { data: row, error } = await db.from('ad_projects').select('id, spec, status').eq('id', id).single();
  if (error || !row) throw new Error(dbHint(error?.message || '광고 없음'));
  const miss = renderProblems(cleanSpec(row.spec), auto);
  if (miss.length) throw new Error(miss.join('\n'));
  const stale = await oldWorker(normRepo(process.env.GITHUB_REPO || ''), process.env.GITHUB_TOKEN || '');
  if (stale) throw new Error(stale);
  const job = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  // 진행 중이 아닐 때만 한 번 잡음 (두 번 눌러도 한 번만)
  const { data: got } = await db.from('ad_projects').update({ status: 'queued', error: null, cancel_requested_at: null, ...(auto ? { auto, variants_state: 'none', variants_error: null } : {}), progress: { job, pct: 0, msg: 'GitHub 렌더 서버를 부르는 중', requested_at: now(), updated_at: now(), run_url: null } })
    .eq('id', id).not('status', 'in', '(queued,rendering)').select('id');
  if (!got?.length) throw new Error('이미 만들고 있습니다');
  await cancelBlocking(`ad_${id}`, job).catch(() => null); // 멈춘 이전 실행 정리
  // 'render' 신호로 보냄: 저장소의 .github/workflows/factory.yml 이 예전 것이어도(ad_render 를 모름) 실행됨. 워커가 ad_ 로 시작하는 id 를 광고로 처리
  try { await dispatch('render', { content_id: `ad_${id}`, ad_id: id, job }); }
  catch (e: any) { await db.from('ad_projects').update({ status: 'failed', error: e.message }).eq('id', id).eq('progress->>job', job); throw e; }
  return job;
}

/** 이 광고 렌더의 GitHub 실행 상태 (아직 시작 전이거나 시작하다 실패했을 때 이유를 보여 줌) */
export const adRun = (id: string, p: any) => ghRunInfo({ job: p?.job, requested_at: p?.requested_at || p?.updated_at }, `ad_${id}`);

/** 워커가 기록을 못 남기고 끝난 렌더(Secret 없음 · 설치 실패 등)를 실패로 바꾸고 이유를 남김 */
export async function checkRun(ad: any) {
  const p = ad.progress || {}, early = ['queued', 'rendering'].includes(ad.status) && Number(p.pct || 0) <= 1;
  if (!p.job || !(early || (ad.status === 'failed' && !p.pct && Date.now() - Date.parse(p.updated_at || 0) < 86400_000))) return null;
  const g = await adRun(ad.id, p).catch(() => null);
  if (!g) return null;
  if (ad.status === 'failed') return g.state === 'completed' && g.conclusion === 'failure' ? g : null;
  if (g.state === 'completed' && Date.now() - Date.parse(p.updated_at || 0) > 15000) {
    const log = (g.log_tail || []).join('\n');
    const why = g.conclusion === 'success' ? '렌더 서버가 광고를 만들지 않고 끝났습니다. 렌더 저장소(' + normRepo(process.env.GITHUB_REPO || '') + ')에 사이트와 같은 코드가 올라가 있는지 확인하세요'
      : /SUPABASE_(URL|SERVICE)/.test(log) ? '렌더 서버에 Supabase 키가 없습니다 → [연결 · 키]에서 [워커에 적용]을 누르세요'
      : g.conclusion === 'cancelled' ? 'GitHub 에서 실행이 취소됐습니다. 다시 시도하세요' : `렌더 서버가 시작하다 멈췄습니다 (단계: ${g.failed_step || '확인 필요'})`;
    // 확인하는 사이 끝났거나 새로 요청됐으면 건드리지 않음
    const { data } = await sbAdmin().from('ad_projects').update({ status: 'failed', error: why }).eq('id', ad.id).in('status', ['queued', 'rendering']).eq('progress->>job', p.job).eq('progress->>updated_at', p.updated_at).select('id');
    if (data?.length) { ad.status = 'failed'; ad.error = why; }
  }
  return g;
}

/** 응답이 끊긴 렌더 · 버전 제작을 실패로 정리 (목록 · 상세를 읽을 때마다) */
export async function reapAds() {
  const db = sbAdmin();
  const L = limitsOf(await getSettings().catch(() => ({})));
  const { data } = await db.from('ad_projects').select('id, status, progress').in('status', ['queued', 'rendering']);
  for (const r of data || []) {
    const idle = Date.now() - Date.parse((r.progress as any)?.updated_at || 0);
    const max = r.status === 'queued' ? L.render_queue_min * 60000 : Math.max(L.render_stall_sec * 1000, 360_000);
    if (idle > max) await db.from('ad_projects').update({ status: 'failed', error: r.status === 'queued' ? `GitHub 렌더 서버가 시작되지 않았습니다 — ${(await adRun(r.id, r.progress).catch(() => null))?.message || 'GitHub > Actions 를 확인하세요'}` : '렌더 서버 응답이 끊겨 정지했습니다 — 다시 시도하세요' }).eq('id', r.id).eq('status', r.status);
  }
  await db.from('ad_projects').update({ variants_state: 'failed', variants_error: '시간이 초과됐습니다 — 다시 시도하세요' }).eq('variants_state', 'running').lt('variants_at', new Date(Date.now() - 6 * 60000).toISOString());
}

// ── 구매심리 5버전 ──────────────────────────────────────────────────
type Cand = { id: string; media: AdMedia; text: string };
/** AI 가 고를 수 있는 보관함 자료: 이름 · 설명이 있는 것만 (화면은 못 보므로) */
export async function candidates(): Promise<Cand[]> {
  const db = sbAdmin();
  const [a, b] = await Promise.all([
    db.from('ad_media').select('id, kind, url, name, note, duration').in('kind', ['video', 'image']).not('note', 'is', null).order('created_at', { ascending: false }).limit(40),
    db.from('content_assets').select('id, kind, url, name, note, duration, contents(topic)').not('note', 'is', null).not('note', 'ilike', '업로드 썸네일%').order('created_at', { ascending: false }).limit(25),
  ]);
  const f = (p: string) => (x: any): Cand => ({ id: `${p}${x.id}`, media: { url: x.url, kind: x.kind, name: x.name || '', duration: x.duration ? Number(x.duration) : null }, text: [x.note, x.contents?.topic].filter(Boolean).join(' · ').slice(0, 120) });
  return [...(a.data || []).map(f('m')), ...(b.data || []).map(f('c'))];
}

export const SYSTEM = `당신은 한국 중소기업 대표를 상대로 숏폼 광고를 만드는 퍼포먼스 마케팅 기획자입니다. 완성된 원본 광고의 화면과 대사를 분석하고, 구매심리 요소를 달리 적용한 버전 5개를 만듭니다.

지켜야 할 사실 규칙
- 숫자 · 날짜 · 기관명은 원본에 있는 것만 씁니다. 새 숫자, 새 혜택, 새 사례나 후기를 만들지 않습니다. 숫자는 아라비아 숫자로 씁니다.
- 승인 · 한도 · 금리를 보장하거나 누구나 된다고 말하지 않습니다. 전체 예산을 한 회사가 받는 금액처럼 말하지 않습니다.
- 광고주는 민간 상담 연결 플랫폼입니다. 정부 · 공공기관이나 언론사처럼 보이는 표현("속보", "뉴스" 등)을 쓰지 않습니다.
- 실제 접수 기간이 원본에 있을 때만 시기를 강조합니다. 선착순 · 마감 임박 표현은 쓰지 않습니다.
- 상대의 불안을 자극하기보다 판단에 필요한 정보를 주는 쪽으로 심리 요소를 씁니다.

문장 규칙
- 대사는 아나운서가 읽는 자연스러운 존댓말. 한 문장에 정보 하나, 소리 내어 읽어 걸리지 않게.
- 첫 장면 대사 첫 문장은 세부 타겟이 "내 얘기"로 느낄 상황이나 질문이어야 합니다.
- 다섯 버전은 타겟 · 첫 문장 · 이야기 순서가 서로 뚜렷하게 달라야 합니다.`;

function prompt(p: AdSpec, cands: Cand[], hook = false) {
  const sc = p.scenes.map((s, i) => ({ src: i + 1, type: s.type, narration: s.narration, low: s.low || '', caps: s.caps || '', ...(s.type === 'media' ? { media: s.media?.name || '' } : { head: s.head, rows: s.rows, src_note: s.src }) }));
  const len = p.scenes.reduce((n, s) => n + s.narration.replace(/\s/g, '').length, 0);
  return `## 원본 광고 (첨부 이미지는 완성 영상의 장면별 화면, 순서대로)
제목: ${p.title.map((t) => t.t).filter(Boolean).join(' / ')}
회사 사실: ${AD_FACTS}
장면:
${JSON.stringify(sc, null, 1)}

## 구매심리 요소
${PSYCH.map((x) => `- ${x.key} (${x.name}): ${x.how}. 주의: ${x.guard}`).join('\n')}

## 버전별 심리 축 (앞이 주, 뒤가 보조)
${AXES.map((a, i) => `${i + 1}번: ${a.join(' + ')}`).join('\n')}

## 세부 타겟
${p.targets?.trim() ? `운영자가 정한 타겟입니다. 위에서부터 버전 1~5에 쓰고, 모자라면 이어서 정하세요.\n${p.targets.trim()}` : '원본의 큰 타겟 안에서 업종 · 업력 · 자금이 필요한 상황이 서로 다른 5개를 정하세요. (예: 설비 교체를 앞둔 금속가공업, 원자재 대금이 몰린 식품 제조업)'}

## 바꿀 수 있는 화면 자료 (장면 내용과 확실히 맞을 때만. 맞는 것이 없으면 "")
${cands.length ? cands.map((c) => `${c.id} [${c.media.kind}] ${c.text}`).join('\n') : '없음'}

## 할 일
1) 원본 분석: 화면(시선이 가는 곳, 글자 양, 장면 흐름)과 대사(첫 문장, 근거, 행동 유도)를 보고 이미 쓰인 심리 요소를 1~5점으로 매기고 약한 곳을 짚습니다.
2) 버전 5개 작성. scenes 는 원본 장면을 src 번호로 가리킵니다. 순서를 바꾸거나 빼도 됩니다(4개 이상, 같은 src 는 한 번만). 숫자 · 일정이 담긴 화면의 표는 그대로 유지되니 대사를 그 화면에 맞추세요. 마지막 장면은 상담 신청 안내입니다.
- 대사 합계는 공백 제외 ${Math.round(len * 0.8)}~${Math.round(len * 1.15)}자
- title 은 3줄: 1줄 16자, 2 · 3줄 11자 이내. 타겟이 드러나게
- low 는 22자 이내 (bars · dates 장면은 "")
- caps 는 대사를 읽는 순서대로 1~2줄, 줄마다 32자 이내, 한 줄 안의 줄바꿈은 " / "

JSON 형식:
{ "analysis": { "summary": "2~3문장", "visual": ["화면에서 본 점"], "script": ["대사에서 본 점"], "psych": [{ "key": "", "score": 1, "why": "" }], "gaps": ["보완할 점"] },
  "versions": [{ "target": "세부 타겟 (25자 이내)", "situation": "이 타겟이 지금 겪는 상황", "principles": ["주 key", "보조 key"], "why": "이 심리 요소가 이 타겟에 맞는 이유", ${hook ? '"hook_visual": "첫 사진 · 영상 장면에 새로 만들 영상 묘사. 영어 1~2문장. 이 타겟의 실제 작업 현장과 행동, 글자 · 로고 · 유명인 없음", ' : ''}"title": ["", "", ""], "scenes": [{ "src": 1, "narration": "", "low": "", "caps": "줄\\n줄", "media": "" }] }] }`;
}

const texts = (v: any) => [...(v.title || []), ...(v.scenes || []).flatMap((s: any) => [s.narration, s.low, s.caps])].map((x) => String(x || ''));
export function problems(v: any, base: AdSpec, extra = ''): string[] {
  const out = checkVersion(texts(v), base, extra);
  const S: any[] = Array.isArray(v?.scenes) ? v.scenes : [];
  const src = S.map((s) => Number(s.src));
  if (S.length < Math.min(4, base.scenes.length) || src.some((n) => !base.scenes[n - 1]) || new Set(src).size !== src.length) out.push('장면 번호가 맞지 않음');
  if (S.some((s) => !String(s.narration || '').trim())) out.push('대사가 빈 장면이 있음');
  const sec = S.reduce((n, s) => n + speechSec(s.narration), 0), b = base.scenes.reduce((n, s) => n + speechSec(s.narration), 0);
  if (sec > Math.max(b * 1.35, 45)) out.push(`대사가 너무 김 (약 ${Math.round(sec)}초)`);
  return out;
}

/** AI 결과 → 광고 틀. 디자인 · 숫자 표 · 출처는 원본 그대로 */
export function toSpec(v: any, base: AdSpec, cands: Cand[]): AdSpec {
  const s = clone(base);
  s.title = s.title.map((t, i) => ({ ...t, t: String(v.title?.[i] || '').trim() }));
  s.targets = '';
  const used = new Set<number>();
  s.scenes = (v.scenes || []).map((x: any): AdScene | null => {
    const n = Number(x.src), o = base.scenes[n - 1];
    if (!o || used.has(n)) return null;
    used.add(n);
    if (x.as === 'media' && o.type !== 'media') return { ...clone(o), auto: false, type: 'media', media: null, flow: null, rows: [], head: '', stamp: '', src: '', narration: String(x.narration || '').trim(), audio: null, dur: 0, low: String(x.low || '').trim(), caps: String(x.caps || '').trim() };
    const c = o.type === 'media' ? cands.find((k) => k.id === x.media) : undefined;
    const hasNote = !!o.src && !o.low; // 출처가 보이는 화면은 하단 바로 가리지 않음
    return { ...clone(o), auto: false, narration: String(x.narration || '').trim(), audio: null, dur: 0, ...(o.flow ? { flow: { ...o.flow, status: 'done' as const } } : {}), low: hasNote ? '' : String(x.low || '').trim(), caps: String(x.caps || '').trim(), ...(c ? { media: c.media } : {}) };
  }).filter(Boolean) as AdScene[];
  return cleanSpec(s);
}

/** 버전의 첫 사진 · 영상 장면을 타겟에 맞는 새 영상으로 예약 (실패하면 원본 영상을 씀) */
function withHook(s: AdSpec, visual: any): AdSpec {
  const f = s.scenes.find((x) => x.type === 'media');
  if (f && String(visual || '').trim().length > 15) f.flow = { status: 'queued', visual: String(visual).slice(0, 900), image: '', role: 'style' };
  return s;
}

/** 완성본 분석 → 세부 타겟별 5버전 저장 → 검사를 통과한 버전은 바로 렌더 */
export async function makeVariants(id: string, by: string) {
  await hydrateEnv(true);
  const db = sbAdmin(), t0 = Date.now();
  const { data: row, error } = await db.from('ad_projects').select('*').eq('id', id).single();
  if (error || !row) throw new Error(dbHint(error?.message || '광고 없음'));
  if (row.parent_id) throw new Error('버전 광고에서는 만들 수 없습니다. 원본 광고에서 눌러 주세요');
  if (row.status !== 'done' || !row.video_url) throw new Error('먼저 영상을 완성하세요. 완성된 화면과 대사를 분석해 만듭니다');
  const { data: got } = await db.from('ad_projects').update({ variants_state: 'running', variants_at: now(), variants_error: null }).eq('id', id).neq('variants_state', 'running').select('id');
  if (!got?.length) throw new Error('이미 5가지 버전을 만들고 있습니다');
  try {
    const base = cleanSpec(row.spec), s = await getSettings(), cands = await candidates();
    const images = ((row.frames as any[]) || []).map((f) => f.url).filter(Boolean).slice(0, 8);
    const o = { system: SYSTEM, images, maxTokens: 14000, chain: (s as any).llm_chain, task: 'ad_variants', meta: { refTable: 'ad_projects', refId: id, by } };
    const ph = (s as any).phrases_off === true ? '' : await phrasesFor('ad', { id }).then((x) => x.text).catch(() => '');
    const hook = !!row.auto?.hook && geminiReady(), body = prompt(base, cands, hook) + ph;
    const res = await ask<any>({ ...o, prompt: body });
    let vs: any[] = (res.data.versions || []).slice(0, 5);
    if (!vs.length) throw new Error('AI 가 버전을 만들지 못했습니다');
    // 규칙에 걸린 버전만 한 번 고쳐 쓰게 함 (서버 시간 안에서)
    const bad = vs.map((v, i) => ({ i, p: problems(v, base) })).filter((x) => x.p.length);
    if (bad.length && Date.now() - t0 < 130_000) {
      try {
        const fix = await ask<any>({ ...o, images: undefined, maxTokens: 9000, prompt: `${body}\n\n## 고쳐 쓰기\n아래 버전만 문제를 고쳐 같은 순서로 다시 쓰세요. 결과는 { "versions": [...] } 이고 ${bad.length}개입니다.\n${bad.map((b) => `문제: ${b.p.join(' / ')}\n${JSON.stringify(vs[b.i])}`).join('\n\n')}` });
        bad.forEach((b, k) => { const n = fix.data.versions?.[k]; if (n && problems(n, base).length < b.p.length) vs[b.i] = { ...vs[b.i], ...n }; });
      } catch (e) { console.warn('버전 고쳐 쓰기 실패', e); }
    }
    vs = vs.filter((v) => Array.isArray(v?.scenes) && v.scenes.some((x: any) => base.scenes[Number(x.src) - 1]));
    const batch = `b${Date.now().toString(36)}`;
    const rows = vs.map((v, i) => {
      const checks = problems(v, base);
      const principles = (Array.isArray(v.principles) ? v.principles : AXES[i]).filter((k: string) => PSYCH.some((p) => p.key === k)).slice(0, 3);
      return {
        name: `${row.name} ${i + 1}. ${String(v.target || '').slice(0, 40)}`, parent_id: id, batch, variant_no: i + 1, target: String(v.target || '').slice(0, 80), auto_variants: false, created_by: by,
        psych: { principles, names: principles.map(psychName), situation: String(v.situation || '').slice(0, 300), why: String(v.why || '').slice(0, 400), checks }, spec: withHook(toSpec(v, base, cands), hook ? v.hook_visual : ''),
      };
    });
    const { data: made, error: e2 } = await db.from('ad_projects').insert(rows).select('id, psych');
    if (e2) throw new Error(e2.message);
    await db.from('ad_projects').update({ analysis: { ...(res.data.analysis || {}), at: now(), model: res.model }, variants_state: 'done', variants_at: now() }).eq('id', id);
    const failed: string[] = [];
    for (const m of made || []) {
      if ((m.psych as any)?.checks?.length) continue; // 검사에 걸린 버전은 사람이 확인한 뒤 렌더
      try { await requestRender(m.id); } catch (e: any) { failed.push(e.message); await db.from('ad_projects').update({ error: e.message }).eq('id', m.id); }
    }
    return { made: made?.length || 0, held: rows.filter((r) => r.psych.checks.length).length, failed };
  } catch (e: any) {
    await db.from('ad_projects').update({ variants_state: 'failed', variants_error: String(e.message || e).slice(0, 400) }).eq('id', id);
    throw e;
  }
}
export { specText };
