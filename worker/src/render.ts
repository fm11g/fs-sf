import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { db, gateOf, getStep, log, notifySite, setStep, settings, syncCurrent, uploadPublic } from './env.js';
import { logUsage } from './usage.js';
import { tts } from './tts.js';
import crypto from 'node:crypto';
import { ttsChain, TTS_PROVIDERS, type TtsProvider } from '../video/tts-core.js';
import { buildProps, narrationOf, speakSec } from '../video/props.js';
import { fillFlow } from './flow.js';
import { outroSec, sceneStarts } from '../video/common.js';
import { getCurrent, Progress, setCurrent } from './progress.js';
import { Watchdog } from './watchdog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const PAD = 0.25; // 장면 사이 호흡(초)

/**
 * 렌더 — 감시견과 경주: [중지]·전체 시간 초과·진행 멈춤이면 기다리지 않고 바로 빠져나감 (StopError).
 * 기준은 설정의 render_timeout_min · render_stall_sec (worker/video/limits.ts)
 */
export async function render(contentId: string) {
  const s = await settings();
  const wd = new Watchdog(contentId, s, getCurrent);
  try {
    return await Promise.race([renderInner(contentId, s, wd), wd.promise]);
  } finally {
    wd.stop();
  }
}

async function renderInner(contentId: string, s0: any, wd: Watchdog) {
  const { data: c, error } = await db.from('contents').select('*').eq('id', contentId).single();
  if (error || !c) throw new Error('콘텐츠 없음');
  // 이 영상만 다른 목소리: 편집기 · 작업대에서 고른 값(design.voice)이 공장 설정보다 우선
  const vo = c.design?.voice && typeof c.design.voice === 'object' ? Object.fromEntries(Object.entries(c.design.voice).filter(([, v]) => v !== '' && v != null)) : {};
  const s = { ...s0, ...vo, ...(vo.tts_provider ? { tts_fallback: (s0.tts_fallback || []).filter((x: string) => x !== vo.tts_provider) } : {}) };
  if (!c.script || !c.design) throw new Error('대사·디자인 단계가 필요합니다');
  const pr = await Progress.start(contentId); // 이미 중지된 요청이면 여기서 멈춤
  setCurrent(pr);
  pr.log(`자동 정지 기준: 전체 ${wd.limits.render_timeout_min}분 · 진행 없음 ${wd.limits.render_stall_sec}초`, 'setup');
  await db.from('contents').update({ status: 'rendering', error: null }).eq('id', contentId);
  const prev = await getStep(contentId, 'render');
  const t0 = Date.now();
  await setStep(contentId, 'render', { state: 'running', started_at: new Date().toISOString(), attempts: (prev.attempts || 0) + 1 });
  await fs.mkdir(OUT, { recursive: true });
  const dScenes: any[] = c.design?.scenes || [];
  pr.set({ scenes: c.script.scenes.map((sc: any) => { const g = dScenes.find((x: any) => x.id === sc.id) || {}; return { id: sc.id, layout: g.layout, headline: String(g.headline || sc.captions?.[0] || '').replace(/\n/g, ' ').slice(0, 40), voice: 'wait' }; }) });

  // 0) Flow 영상: 예약된 장면 · 자동 자료화면 생성 (없으면 건너뜀)
  await fillFlow(c, s, pr, () => wd.guard());

  // 1) AI 목소리: 장면별 TTS → 실제 길이로 타이밍 확정
  await log(contentId, 'voice', 'running');
  const n = c.script.scenes.length;
  const chain = ttsChain(s);
  const plabel = (p: string) => TTS_PROVIDERS.find((x) => x.id === p)?.label || p;
  await pr.begin('voice', `${n}개 장면 · ${chain.map(plabel).join(' → ')} · 속도 ${s.tts_speed || 1}`);
  let voiceBy: TtsProvider | undefined; // 첫 장면에서 성공한 제공자로 영상 전체를 읽음 (목소리 섞이지 않게)
  const audio: any[] = [];
  const ttsRows: any[] = [];
  for (const [i, sc] of c.script.scenes.entries()) {
    // 영상 편집기에서 바꾼 내레이션이 있으면 그 문장으로 읽음
    const g = dScenes.find((x: any) => x.id === sc.id) || (dScenes.length === c.script.scenes.length && !dScenes.some((x: any) => x.id === sc.id) ? dScenes[i] : undefined);
    if (g?.removed) continue; // 편집기에서 삭제한 장면은 녹음하지 않음
    const text = narrationOf(sc, g);
    wd.guard();
    const row = pr.p.scenes?.[i];
    // Flow AI 아나운서 장면: 영상 속 목소리로 말하므로 TTS 생략 (길이 = 영상 길이)
    const sp = speakSec(g);
    if (sp != null) {
      audio.push({ id: sc.id, url: '', duration: Number(sp.toFixed(2)), text });
      if (row) Object.assign(row, { voice: 'done', sec: sp });
      pr.log(`장면 ${i + 1} ${sc.id} — Flow 아나운서 영상 목소리 사용 (${sp.toFixed(1)}초)`, 'voice');
      continue;
    }
    if (row) row.voice = 'running';
    pr.step('voice', (i / n) * 100, `장면 ${i + 1}/${n} 읽는 중 — "${text.slice(0, 24)}${text.length > 24 ? '…' : ''}"`);
    const tt = Date.now();
    const v = await tts(text, s, voiceBy);
    const { buf, duration } = v;
    if (!voiceBy) {
      voiceBy = v.provider;
      for (const t of v.tried) pr.log(`${plabel(t.provider)} 실패 → 다음 제공자로: ${t.error.slice(0, 160)}`, 'voice', 'warn');
      pr.log(`목소리 제공자: ${plabel(v.provider)} · ${v.model}`, 'voice');
      if (v.rescued) pr.log(`설정한 목소리가 모두 실패해 키가 있는 ${plabel(v.provider)} 로 대신 읽었습니다 — [설정 › AI 목소리]에서 모델·목소리를 다시 고르고 [▶]로 확인하세요`, 'voice', 'warn');
    }
    ttsRows.push({ kind: 'tts', platform: v.provider, model: v.model, price_key: v.priceKey, units: v.unitKind === '분' ? Number((duration / 60).toFixed(4)) : text.length, unit: v.unitKind, ms: Date.now() - tt });
    // 파일 이름에 대사 · 목소리 지문을 넣어 대사를 바꾸면 반드시 새 파일 (예전 목소리 재사용 방지)
    const fp = crypto.createHash('sha1').update(`${text}|${v.provider}|${v.model}|${s.tts_speed || 1}`).digest('hex').slice(0, 10);
    const url = await uploadPublic(`contents/${c.slug}/voice-${sc.id}-${fp}.${v.ext}`, buf, v.mime);
    audio.push({ id: sc.id, url, duration: Number((duration + PAD).toFixed(2)), text }); // text: 편집기에서 대사가 바뀌었는지 판단용
    if (row) Object.assign(row, { voice: 'done', voice_url: url, sec: Number((duration + PAD).toFixed(2)) });
    pr.log(`장면 ${i + 1} ${sc.id} 목소리 ${duration.toFixed(1)}초 · ${text.length}자 (${((Date.now() - tt) / 1000).toFixed(1)}초 걸림)`, 'voice');
    pr.step('voice', ((i + 1) / n) * 100);
  }
  await logUsage(ttsRows, { contentId, step: 'render', task: 'tts' });
  await log(contentId, 'voice', 'done', `총 ${audio.reduce((n, a) => n + a.duration, 0).toFixed(1)}초`);
  await pr.done('voice', `총 ${audio.reduce((n, a) => n + a.duration, 0).toFixed(1)}초`);

  // 2) BGM 선택
  await pr.begin('bgm');
  let bgmUrl: string | null = null;
  let bgmName = '';
  let bgmVol: number | null = null; // 곡별 기본 음량 (편집기에서 정한 값이 있으면 그것이 우선)
  const vcol = async (q: any) => { const r = await q; return r.error && /volume/.test(r.error.message) ? null : r; };
  if (c.bgm_id) {
    const r = (await vcol(db.from('bgm_tracks').select('url, title, volume').eq('id', c.bgm_id).single())) || (await db.from('bgm_tracks').select('url, title').eq('id', c.bgm_id).single());
    const t: any = r.data;
    bgmUrl = t?.url ?? null; bgmName = t ? `지정 음원 "${t.title}"` : ''; bgmVol = t?.volume ?? null;
  } else {
    const r = (await vcol(db.from('bgm_tracks').select('url, mood, title, volume').eq('active', true))) || (await db.from('bgm_tracks').select('url, mood, title').eq('active', true));
    const tracks: any[] = r.data || [];
    const pool = tracks.filter((t) => t.mood === c.plan?.mood);
    const pick = (pool.length ? pool : tracks)[Math.floor(Math.random() * ((pool.length || tracks.length) || 1))];
    bgmUrl = pick?.url ?? null; bgmVol = pick?.volume ?? null; bgmName = pick ? `"${pick.title}" (${pool.length ? `무드 ${c.plan?.mood}` : '무드 맞는 음원 없어 무작위'})` : '';
  }
  const volNow = c.design?.bgm_volume ?? bgmVol ?? s.bgm_volume ?? 0.12;
  await pr.done('bgm', `${bgmName || 'BGM 없음'}${bgmUrl ? ` · 음량 ${Math.round(volNow * 100)}%` : ''}`);

  // 3) 모션그래픽 + 자막 + 음성 + BGM 합성
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date());
  const outro = s.outro_on === false ? null : { on: true, sec: Number(s.outro_sec) || 2.8, url: s.outro_url || s.tpf_site_url || 'https://todaypolicyfund.co.kr', tagline: s.outro_tagline || '', logoUrl: s.outro_logo_url || '' };
  const inputProps = buildProps(c, { brand: c.design?.brand_text || s.brand, dateLabel, audio, bgmUrl, bgmVolume: bgmVol ?? s.bgm_volume ?? null, outro });
  const scenes = inputProps.scenes;
  const totalSec = scenes.reduce((n, x) => n + x.durationSec, 0) + outroSec(inputProps); // 편집기의 장면 여백(hold) · 엔딩 카드 포함

  await log(contentId, 'render', 'running', `${scenes.length}개 장면 · ${inputProps.size?.w}x${inputProps.size?.h}`);
  wd.guard();
  await pr.begin('bundle', `${inputProps.template === 'news' ? '언론사' : '기본'} 템플릿 · ${inputProps.size?.w}x${inputProps.size?.h}`);
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'video/index.ts'), onProgress: (x: number) => pr.step('bundle', x * 0.9) });
  const composition = await selectComposition({ serveUrl, id: 'Short', inputProps });
  const total = composition.durationInFrames;
  const starts = sceneStarts(inputProps);
  pr.set({
    size: `${composition.width}x${composition.height}`,
    frames: { done: 0, encoded: 0, total },
    scenes: scenes.map((x: any, i: number) => ({ ...(pr.p.scenes?.find((r) => r.id === x.id) || { id: x.id }), sec: Number(x.durationSec.toFixed(2)), from: starts[i], to: i + 1 < starts.length ? starts[i + 1] : total })),
  });
  await pr.done('bundle', `${total}프레임 · ${(total / 30).toFixed(1)}초 · 30fps`);
  const mp4 = path.join(OUT, `${c.slug}.mp4`);
  wd.guard();
  const { cancelSignal, cancel } = makeCancelSignal();
  wd.whenStop(cancel); // 중지·자동 정지 → Remotion 렌더 즉시 취소
  await pr.begin('frames', `${total}프레임`);
  const tf = Date.now();
  let encStarted = false;
  await renderMedia({
    composition, serveUrl, inputProps, codec: 'h264', audioCodec: 'aac', crf: 20, outputLocation: mp4, cancelSignal,
    onProgress: ({ renderedFrames, encodedFrames, stitchStage }) => {
      const el = (Date.now() - tf) / 1000;
      const fps = el > 0 ? renderedFrames / el : 0;
      const si = Math.max(0, starts.findIndex((f, i) => renderedFrames >= f && renderedFrames < (starts[i + 1] ?? Infinity)));
      const sc = scenes[si] as any;
      pr.p.frames = { done: renderedFrames, encoded: encodedFrames, total, fps: Math.round(fps * 10) / 10 };
      if (renderedFrames < total) {
        pr.step('frames', (renderedFrames / total) * 100, `${renderedFrames}/${total} 프레임 · 장면 ${si + 1}/${scenes.length}${sc?.layout ? ` (${sc.layout})` : ''} · ${fps.toFixed(1)}fps`);
      } else if (pr.p.stages.frames.state !== 'done') {
        pr.done('frames', `${total}프레임 · 평균 ${fps.toFixed(1)}fps`);
      }
      if (!encStarted && encodedFrames > 0) { encStarted = true; pr.p.stages.encode = { state: 'running', pct: 0, started_at: new Date().toISOString() }; pr.log('인코딩 시작 (그리면서 동시에 압축)', 'encode'); }
      if (encStarted && pr.p.stages.encode.state !== 'done') {
        pr.step('encode', stitchStage === 'muxing' ? 95 : (encodedFrames / total) * 90, stitchStage === 'muxing' ? '목소리·BGM 합치는 중' : `${encodedFrames}/${total} 프레임 압축`);
      }
    },
  });
  if (pr.p.stages.frames.state !== 'done') await pr.done('frames');
  const mp4Size = (await fs.stat(mp4)).size;
  await pr.done('encode', `H.264 · ${(mp4Size / 1048576).toFixed(1)}MB`);

  // 4) 썸네일 + 정보글용 이미지 (장면별 정지 화면)
  let from = 0;
  const marks = scenes.map((x: any) => { const f = Math.round((from + Math.min(1.2, x.durationSec * 0.6)) * 30); from += x.durationSec; return { id: x.id, f, headline: x.headline }; });
  const pickIdx = [...new Set([0, Math.floor(marks.length / 3), Math.floor((marks.length * 2) / 3), marks.length - 1])];
  const images: { url: string; alt: string }[] = [];
  await pr.begin('stills', `${pickIdx.length}장`);
  for (const [k, i] of pickIdx.entries()) {
    wd.guard();
    pr.step('stills', (k / pickIdx.length) * 100, `장면 ${i + 1} 정지 화면`);
    const out = path.join(OUT, `${c.slug}-${marks[i].id}.jpg`);
    await renderStill({ composition, serveUrl, inputProps, frame: marks[i].f, output: out, imageFormat: 'jpeg', jpegQuality: 88 });
    const url = await uploadPublic(`contents/${c.slug}/still-${marks[i].id}.jpg`, await fs.readFile(out), 'image/jpeg');
    images.push({ url, alt: `${c.topic || s.brand} - ${marks[i].headline}` });
    pr.set({ stills: images.map((x) => x.url) });
  }
  await pr.done('stills', `${images.length}장`);

  wd.guard();
  await pr.begin('upload', `${(mp4Size / 1048576).toFixed(1)}MB`);
  const videoUrl = await uploadPublic(`contents/${c.slug}/short.mp4`, await fs.readFile(mp4), 'video/mp4');
  await pr.done('upload');
  await pr.begin('check');
  await db.from('contents').update({
    status: 'rendered', video_url: videoUrl, thumbnail_url: c.design?.thumb?.url || images[0]?.url || null, images, // 작업대에서 고른 썸네일이 있으면 그대로 audio: { scenes: audio, bgmUrl, totalSec },
  }).eq('id', contentId);
  // 규칙 검사 + 결정 방식 적용 (영상 내용은 사람이 확인하는 것이 기본)
  const checks = [
    totalSec < 36 || totalSec > 54
      ? { level: totalSec < 30 || totalSec > 60 ? 'error' : 'warn', msg: `영상 길이 ${totalSec.toFixed(1)}초 (9장면 + 엔딩 36~54초 권장) → 대사 글자수나 말 속도를 조정` }
      : { level: 'ok', msg: `영상 길이 ${totalSec.toFixed(1)}초` },
    bgmUrl ? { level: 'ok', msg: 'BGM 적용' } : { level: 'warn', msg: 'BGM 없음 (설정에서 음원 업로드)' },
  ];
  // 렌더 서버 사용 시간 (GitHub Actions 분 단위 과금 기준)
  await logUsage([{ kind: 'render', platform: process.env.GITHUB_ACTIONS ? 'github' : 'local', model: 'remotion', price_key: 'actions', units: (Date.now() - t0) / 60000, unit: '분', ms: Date.now() - t0 }], { contentId, step: 'render', task: 'render' });
  const { data: costRows } = await db.from('usage_log').select('cost_usd').eq('content_id', contentId).eq('step', 'render');
  const renderCost = (costRows || []).reduce((n: number, r: any) => n + Number(r.cost_usd || 0), 0);
  const gate = await gateOf('render');
  const pass = gate !== 'manual' && !checks.some((k) => k.level === 'error');
  const t = new Date().toISOString();
  await setStep(contentId, 'render', {
    state: pass ? 'approved' : 'review', decided_by: pass ? (gate === 'ai' ? 'ai' : 'auto') : null, decided_at: pass ? t : null,
    checks, finished_at: t, work_ms: Number(prev.work_ms || 0) + (Date.now() - t0), cost_usd: Math.round(renderCost * 1e6) / 1e6,
  });
  await syncCurrent(contentId);
  await log(contentId, 'render', 'done', `${totalSec.toFixed(1)}초 영상 · ${pass ? '자동 승인' : '검수 대기'}`);
  for (const k of checks) if (k.level !== 'ok') pr.log(k.msg, 'check', k.level === 'error' ? 'error' : 'warn');
  await pr.done('check', `${totalSec.toFixed(1)}초 · ${pass ? '자동 승인' : '검수 대기'}`);
  await pr.finish({ video_url: videoUrl, total_sec: Number(totalSec.toFixed(1)), approved: pass });
  setCurrent(null);
  await notifySite('render_done', contentId, 'render');
  return { videoUrl, mp4, approved: pass };
}
