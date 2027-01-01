import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { parseBuffer } from 'music-metadata';
import { db, env, settings, uploadPublic } from './env.js';
import { logUsage } from './usage.js';
import { sayRule } from '../video/ad-say.js';
import { synth } from '../video/tts-core.js';
import { AD_FPS, adTimeline, cleanSpec, needsVoice, sayOf, voiceFp, type AdMedia, type AdSpec } from '../video/ad-core.js';
import { flowJobs, makeAdClip, mergeBuilt } from '../video/ad-flow.js';
import { limitsOf } from '../video/limits.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
class AdStop extends Error {}
class AdHold extends Error {}
const site = async (p: string, body: any) => {
  const r = await fetch(`${env('SITE_URL').replace(/\/$/, '')}${p}`, { method: 'POST', signal: AbortSignal.timeout(295_000), headers: { 'content-type': 'application/json', 'x-worker-secret': env('WORKER_SECRET') }, body: JSON.stringify(body) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `${p} ${r.status}`);
  return j;
};

/** 기본 틀에 포함된 파일(/ads/…)은 사이트 주소를 붙여 읽음 */
const abs = (u?: string) => (u?.startsWith('/') ? `${env('SITE_URL').replace(/\/$/, '')}${u}` : u || '');
const absM = <T extends AdMedia | null | undefined>(m: T): T => (m ? { ...m, url: abs(m.url) } : m) as T;

/**
 * 광고 렌더: Fish Audio 음성(바뀐 장면만) → Remotion 'Ad' → 정지 화면(AI 분석용) → 저장.
 * 원본 광고이고 '자동 5버전'이 켜져 있으면 사이트에 버전 제작을 요청한다.
 */
export async function renderAd(id: string) {
  if (!id) throw new Error('AD_ID 가 없습니다');
  const { data: row, error } = await db.from('ad_projects').select('*').eq('id', id).single();
  if (error || !row) throw new Error(`광고를 찾을 수 없음: ${error?.message || id}`);
  const job = process.env.RENDER_JOB || row.progress?.job || '';
  // 다시 요청해 이 실행이 낡았거나 이미 중지됐으면 그대로 끝냄
  if (row.progress?.job && job !== row.progress.job) return console.log('더 새 렌더 요청이 있어 건너뜀');
  if (row.cancel_requested_at || !['queued', 'rendering'].includes(row.status)) return console.log(`렌더 대기 상태가 아님 (${row.status}) — 종료`);

  const t0 = Date.now();
  const S = await settings();
  // AI 대본 · 영상까지 만들면 오래 걸리므로 제한을 늘림 (GitHub 작업 제한 45분 안에서)
  let limit = limitsOf(S).render_timeout_min * 60000;
  if (row.auto?.state === 'queued') limit = Math.max(limit, 40 * 60000);
  const run_url = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;
  let last = 0;
  const step = async (pct: number, msg: string, force = true) => {
    if (!force && Date.now() - last < 2500) return;
    last = Date.now();
    if (force) console.log(`[ad] ${Math.round(pct)}% ${msg}`);
    await db.from('ad_projects').update({ progress: { job, pct: Math.round(pct), msg, updated_at: new Date().toISOString(), run_url } }).eq('id', id).eq('status', 'rendering');
  };
  await db.from('ad_projects').update({ status: 'rendering', error: null }).eq('id', id);

  const { cancelSignal, cancel } = makeCancelSignal();
  let stopped: AdStop | null = null, replaced = false;
  const timer = setInterval(async () => {
    const { data } = await db.from('ad_projects').select('cancel_requested_at, progress').eq('id', id).maybeSingle();
    if (data?.progress?.job && data.progress.job !== job) { replaced = true; stopped = new AdStop('새 렌더 요청으로 바뀜'); }
    else if (!data || data.cancel_requested_at) stopped = new AdStop('사용자가 중지함');
    else if (Date.now() - t0 > limit) stopped = new AdStop(`제한 시간 ${Math.round(limit / 60000)}분을 넘어 자동 정지`);
    if (stopped) { clearInterval(timer); cancel(); }
  }, 4000);
  const guard = () => { if (stopped) throw stopped; };

  try {
    await fs.mkdir(OUT, { recursive: true });
    // 0) 전부 자동: AI 대본 → 장면별 영상 계획 (사이트가 AI 를 부르고 저장)
    if (row.auto?.state === 'queued') {
      const beat = setInterval(() => void step(3, 'AI 가 대본과 장면을 준비하는 중'), 15000);
      try {
        if (row.auto.script !== 'keep') {
          await step(2, 'AI 가 대본을 쓰는 중');
          const r = await site('/api/ads/auto', { id, step: 'script' });
          if (r.held?.length) throw new AdHold(`AI 대본에 확인할 점이 있어 멈췄습니다: ${r.held.join(' / ')}. 대본을 고친 뒤 "지금 대본 그대로"로 다시 시작하세요`);
        }
        guard();
        if (row.auto.video !== 'off') { await step(4, '장면마다 어떤 영상을 만들지 정하는 중'); await site('/api/ads/auto', { id, step: 'plan' }); }
      } finally { clearInterval(beat); }
      const { data: re } = await db.from('ad_projects').select('spec').eq('id', id).single();
      row.spec = re!.spec;
      await db.from('ad_projects').update({ auto: { ...row.auto, state: 'done' } }).eq('id', id);
    }
    const spec = cleanSpec(row.spec);
    // 1) 음성 — 대사나 목소리가 바뀐 장면만
    const todo = spec.scenes.filter((s) => needsVoice(s, spec.voice));
    const rows: any[] = [];
    // Claude 가 읽기 대본을 쓰고(사이트 API), 못 받으면 숫자 읽기만 규칙으로
    const unread = todo.filter((s) => spec.voice.read && !sayOf(s, spec.voice));
    if (unread.length) {
      await step(4, 'Claude 가 읽기 대본을 쓰는 중');
      const r = await site('/api/ads/auto', { id, step: 'read', items: unread.map((s) => ({ id: s.id, text: s.narration })) }).catch((e) => { console.warn('읽기 대본 실패:', e.message); return { says: {} }; });
      if (r.note) console.warn(r.note);
      for (const s of unread) s.say = { src: s.narration, t: r.says?.[s.id]?.t || sayRule(s.narration) };
    }
    for (const [i, s] of todo.entries()) {
      guard();
      await step(5 + (i / Math.max(1, todo.length)) * 15, `Fish Audio 음성 ${i + 1}/${todo.length}`);
      const text = sayOf(s, spec.voice) || s.narration, r = await synth('fish', text, spec.voice, process.env);
      const m = await parseBuffer(r.buf, { mimeType: r.mime });
      const fp = voiceFp(s.narration, spec.voice);
      s.audio = { url: await uploadPublic(`ads/${id}/voice-${s.id}-${fp}.${r.ext}`, r.buf, r.mime), duration: Number((m.format.duration || 0).toFixed(3)) || 1, fp };
      rows.push({ kind: 'tts', platform: 'fish', model: r.model, price_key: r.priceKey, units: text.length, unit: r.unitKind });
    }
    // 대사를 지운 장면의 예전 음성은 쓰지 않음
    for (const s of spec.scenes) if (!s.narration.trim() && s.audio?.fp !== 'upload') s.audio = null;
    await logUsage(rows, { task: 'tts', refTable: 'ad_projects', refId: id });

    // 2) Flow 영상 (예약된 장면만)
    guard();
    await makeClips(id, spec, S, step, guard);

    // 3) 화면
    guard();
    await step(22, '화면 구성 준비');
    const props = { spec: { ...spec, bg: { ...spec.bg, media: absM(spec.bg.media) }, logo: { ...spec.logo, url: abs(spec.logo.url) }, bgm: { ...spec.bgm, url: abs(spec.bgm.url) }, scenes: spec.scenes.map((s) => ({ ...s, media: absM(s.media), audio: s.audio ? { ...s.audio, url: abs(s.audio.url) } : null })) } };
    // 지워졌거나 열리지 않는 자료가 있으면 그리기 전에 어느 것인지 알려 줌
    const used: [string, string | undefined][] = [...props.spec.scenes.flatMap((s, i): [string, string | undefined][] => [[`${i + 1}번 장면의 사진 · 영상`, s.type === 'media' ? s.media?.url : ''], [`${i + 1}번 장면의 음성`, s.audio?.url]]), ['뒷배경', props.spec.bg.type === 'media' ? props.spec.bg.media?.url : ''], ['로고', props.spec.logo.mode !== 'text' ? props.spec.logo.url : ''], ['배경음악', props.spec.bgm.url]];
    const broken = (await Promise.all(used.filter(([, u]) => u).map(async ([n, u]) => {
      for (let k = 0; k < 3; k++) {
        try { const r = await fetch(u!, { headers: { range: 'bytes=0-0' }, signal: AbortSignal.timeout(30_000) }); await r.body?.cancel(); if (r.ok) return ''; if (r.status < 500 && r.status !== 429) return `${n} (${r.status})`; } catch { /* 다시 */ }
        await new Promise((ok) => setTimeout(ok, 1500 * (k + 1)));
      }
      return `${n} (연결 안 됨)`;
    }))).filter(Boolean);
    if (broken.length) throw new Error(`파일을 열 수 없습니다: ${broken.join(', ')}. 편집 화면에서 다시 고르거나 음성을 다시 만들어 주세요`);
    const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'video/index.ts') });
    const composition = await selectComposition({ serveUrl, id: 'Ad', inputProps: props, timeoutInMilliseconds: 120_000 });
    const total = composition.durationInFrames;
    const mp4 = path.join(OUT, `ad-${id}.mp4`);
    guard();
    // 큰 영상 자료를 받는 동안 기다리는 시간을 넉넉히(기본 30초). 실패하면 천천히 한 번 더
    const draw = (slow: boolean) => renderMedia({
      composition, serveUrl, inputProps: props, codec: 'h264', audioCodec: 'aac', crf: 20, outputLocation: mp4, cancelSignal, timeoutInMilliseconds: 120_000, concurrency: slow ? 1 : null,
      onProgress: ({ renderedFrames }) => { void step(25 + (renderedFrames / total) * 60, `${slow ? '다시 ' : ''}영상 그리는 중 ${renderedFrames}/${total}`, false); },
    });
    try { await draw(false); }
    catch (e: any) { guard(); console.warn('렌더 실패 — 한 번 더:', e.message); await step(25, '한 번 실패해 다시 그리는 중'); await draw(true); }

    // 4) 장면별 정지 화면 — AI 가 완성 화면을 보고 분석
    const frames: { url: string; scene: number }[] = [];
    const tl = adTimeline(spec).scenes;
    for (const [i, x] of tl.entries()) {
      guard();
      await step(86 + (i / tl.length) * 8, `정지 화면 ${i + 1}/${tl.length}`);
      const out = path.join(OUT, `ad-${id}-${i}.jpg`);
      await renderStill({ composition, serveUrl, inputProps: props, timeoutInMilliseconds: 120_000, frame: Math.min(total - 1, x.from + Math.round(x.len * 0.85)), output: out, imageFormat: 'jpeg', jpegQuality: 80, scale: 0.5 });
      frames.push({ scene: i + 1, url: await uploadPublic(`ads/${id}/frame-${i + 1}.jpg`, await fs.readFile(out), 'image/jpeg') });
    }
    guard();
    await step(95, '저장 중');
    const video_url = await uploadPublic(`ads/${id}/ad.mp4`, await fs.readFile(mp4), 'video/mp4');
    // 렌더하는 동안 편집기에서 고친 내용은 지키고, 새 음성만 넣음
    const { data: now } = await db.from('ad_projects').select('spec').eq('id', id).single();
    const merged = mergeNow(cleanSpec(now?.spec || spec), spec);
    await db.from('ad_projects').update({
      spec: merged, status: 'done', error: null, video_url, thumb_url: frames[0]?.url || null, frames, total_sec: Number((total / AD_FPS).toFixed(1)), rendered_at: new Date().toISOString(),
      progress: { job, pct: 100, msg: '완성', updated_at: new Date().toISOString(), run_url },
    }).eq('id', id);
    await logUsage([{ kind: 'render', platform: process.env.GITHUB_ACTIONS ? 'github' : 'local', model: 'remotion', price_key: 'actions', units: (Date.now() - t0) / 60000, unit: '분', ms: Date.now() - t0 }], { task: 'render', refTable: 'ad_projects', refId: id });
    console.log('완성', video_url);
  } catch (e: any) {
    const err = stopped || e;
    if (err instanceof AdHold) { await db.from('ad_projects').update({ status: 'draft', error: err.message.slice(0, 500), auto: { ...row.auto, state: 'held', script: 'keep' }, progress: { job, pct: 0, msg: '확인 필요', updated_at: new Date().toISOString(), run_url } }).eq('id', id); return console.log('멈춤:', err.message); }
    if (!replaced) await db.from('ad_projects').update({ status: 'failed', error: String(err.message || err).slice(0, 500), progress: { job, pct: 0, msg: '실패', updated_at: new Date().toISOString(), run_url } }).eq('id', id);
    if (stopped) return console.log('중지:', err.message);
    throw e;
  } finally { clearInterval(timer); }

  // 최종 광고 문구를 문구 보관함 · GitHub 에 (실패해도 매일 동기화에서 다시)
  try {
    await fetch(`${env('SITE_URL').replace(/\/$/, '')}/api/phrases`, { method: 'POST', signal: AbortSignal.timeout(30_000), headers: { 'content-type': 'application/json', 'x-worker-secret': env('WORKER_SECRET') }, body: JSON.stringify({ action: 'collect', ad_id: id }) });
  } catch (e: any) { console.warn('문구 보관 요청 실패:', e.message); }

  // 5) 원본이면 5가지 버전 자동 제작 (실패해도 완성본은 그대로 — 화면에서 다시 누를 수 있음)
  if (!row.parent_id && row.auto_variants && row.variants_state === 'none') {
    try {
      const r = await fetch(`${env('SITE_URL').replace(/\/$/, '')}/api/ads/variants`, {
        method: 'POST', signal: AbortSignal.timeout(295_000), headers: { 'content-type': 'application/json', 'x-worker-secret': env('WORKER_SECRET') }, body: JSON.stringify({ id }),
      });
      console.log('5버전 요청:', r.status, (await r.text()).slice(0, 300));
    } catch (e: any) { console.warn('5버전 요청 실패:', e.message); }
  }
}

const mergeNow = (now: AdSpec, built: AdSpec) => mergeBuilt(now, built, (a, b) => needsVoice(a, now.voice) && b.audio?.fp === voiceFp(a.narration, now.voice));

/** 예약된 장면 영상 생성 (2개씩). 실패한 장면은 원래 자료 → 참고 사진 → 기본 사진으로 대신하고 렌더는 계속 */
async function makeClips(id: string, spec: AdSpec, S: any, step: (p: number, m: string, f?: boolean) => Promise<void>, guard: () => void) {
  const jobs = flowJobs(spec), key = String(process.env.GEMINI_API_KEY || ''), rows: any[] = [];
  if (!jobs.length) return;
  let n = 0;
  const beat = setInterval(() => void step(21, `AI 영상 만드는 중 ${n}/${jobs.length} (한 장면에 1~4분)`), 12000);
  await step(21, `AI 영상 만드는 중 0/${jobs.length} (한 장면에 1~4분)`);
  try {
    for (let i = 0; i < jobs.length; i += 2) {
      guard();
      await Promise.all(jobs.slice(i, i + 2).map(async (s) => {
        const f = s.flow!;
        try {
          if (key.length < 10) throw new Error('GEMINI_API_KEY 가 없습니다');
          const c = await makeAdClip(s, S, key, env('SITE_URL'));
          const p = `ads/library/flow-${Date.now().toString(36)}-${s.id}.mp4`, url = await uploadPublic(p, c.buf, c.mime), name = `AI 영상 ${s.low || s.narration.slice(0, 20)}`;
          await db.from('ad_media').insert({ kind: 'video', path: p, url, name, note: f.visual.slice(0, 300) || null, mime: c.mime, size: c.buf.length, duration: c.duration, created_by: 'Flow' });
          s.media = { url, kind: 'video', name, duration: c.duration, ai: true }; s.flow = { ...f, status: 'done', error: undefined };
          rows.push({ kind: 'video', platform: 'gemini', model: c.model, units: c.duration || 8, unit: '초', ms: c.ms });
        } catch (e: any) {
          console.warn(`장면 ${s.id} AI 영상 실패: ${e.message}`);
          s.flow = { ...f, status: 'failed', error: String(e.message).slice(0, 300) };
          if (!s.media?.url) s.media = { url: f.image || spec.refs[0]?.url || '/ads/i3.jpg', kind: 'image', name: '대체 사진' };
          rows.push({ kind: 'video', platform: 'gemini', model: S.flow_model || 'gemini-omni-1.2-flash', units: 0, unit: '초', ok: false, error: e.message });
        }
        n++;
      }));
      // 돈이 든 결과라 바로 저장 — 이후 렌더가 실패해도 다시 만들지 않음
      const { data: now } = await db.from('ad_projects').select('spec').eq('id', id).single();
      if (now) await db.from('ad_projects').update({ spec: mergeNow(cleanSpec(now.spec), spec) }).eq('id', id);
    }
  } finally { clearInterval(beat); await logUsage(rows, { task: 'flow_video', refTable: 'ad_projects', refId: id }); }
}
