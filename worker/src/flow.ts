import crypto from 'node:crypto';
import { db, uploadPublic } from './env.js';
import type { Progress } from './progress.js';
import { buildFlowPrompt, flowCfgOf, generateFlowClip, type FlowImage, type FlowMode } from '../video/flow-core.js';
import { logUsage } from './usage.js';

/**
 * 렌더 전에 Flow 영상 채우기
 *  ① 편집기에서 [렌더할 때 생성]으로 예약한 장면 (media.flow.status = 'queued', 아직 영상 없음)
 *  ② 설정 [Flow 영상 › 자동]: 자료가 없는 장면에 자료화면을 자동으로 (off · hook=첫 장면만 · broll=자료화면 장면 우선 최대 n개)
 * 만든 영상은 첨부함(content_assets)에도 등록 → 편집기에서 다시 쓸 수 있음. 실패한 장면은 건너뛰고 렌더는 계속
 */
const PREFER = ['footage', 'breaking', 'hook', 'headline', 'stat', 'document'];

export async function fillFlow(c: any, s: any, pr: Progress, guard: () => void): Promise<number> {
  const key = String(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '');
  const scenes: any[] = c.design?.scenes || [];
  const live = scenes.filter((g) => !g.removed);
  const jobs: { g: any; mode: FlowMode; prompt: string; firstFrame: boolean; auto: boolean }[] = [];
  const scriptOf = (id: string) => (c.script?.scenes || []).find((x: any) => x.id === id) || {};

  for (const g of live) {
    const f = g.media?.flow;
    if (f?.status === 'queued' && !g.media?.url && f.prompt) jobs.push({ g, mode: f.mode || 'broll', prompt: f.prompt, firstFrame: !!f.firstFrame, auto: false });
  }
  const auto = String(s.flow_auto || 'off');
  if (auto !== 'off') {
    const max = Math.max(0, Math.min(9, Number(s.flow_auto_max ?? 2)));
    const free = live.filter((g) => !g.media?.url && !g.media?.flow && !jobs.some((j) => j.g === g));
    const pick = auto === 'hook' ? free.slice(0, 1).filter((g) => g === live[0])
      : [...free].sort((a, b) => (PREFER.indexOf(a.layout) + 1 || 99) - (PREFER.indexOf(b.layout) + 1 || 99)).slice(0, max);
    for (const g of pick) {
      const sc = scriptOf(g.id);
      jobs.push({ g, mode: 'broll', auto: true, firstFrame: false, prompt: buildFlowPrompt({ mode: 'broll', narration: g.narration || sc.narration, headline: g.headline, kicker: g.kicker, sub: g.sub, topic: c.topic, style: s.flow_style }) });
    }
  }
  if (!jobs.length) { pr.p.stages.flow = { state: 'skip', detail: '예약된 Flow 영상 없음' }; return 0; }
  if (key.length < 10) {
    await pr.begin('flow');
    pr.log('GEMINI_API_KEY 가 없어 Flow 영상을 만들지 못했습니다 — [연결·키]에 넣거나 Google Flow 에서 만든 mp4 를 편집기에서 올리세요', 'flow', 'warn');
    await pr.done('flow', '키 없음 · 건너뜀');
    return 0;
  }

  await pr.begin('flow', `${jobs.length}개 장면 · ${s.flow_backend === 'veo' ? 'Veo' : 'Gemini Omni'}`);
  const cfg = flowCfgOf(s, key);
  let anchorImg: FlowImage | undefined;
  if (jobs.some((j) => j.firstFrame) && s.flow_anchor_image) {
    try {
      const r = await fetch(s.flow_anchor_image);
      if (r.ok) anchorImg = { data: Buffer.from(await r.arrayBuffer()).toString('base64'), mime: (r.headers.get('content-type') || 'image/jpeg').split(';')[0] };
    } catch { /* 기준 이미지 없이 */ }
  }
  // 진행 표시 (생성은 1~4분 — 감시견이 '멈춤'으로 보지 않게 조금씩 올림)
  const t0 = Date.now();
  const beat = setInterval(() => pr.step('flow', Math.min(95, ((Date.now() - t0) / (jobs.length * 150000)) * 100)), 10000);
  let ok = 0;
  const rows: any[] = [];
  try {
    // 동시에 2개씩
    for (let i = 0; i < jobs.length; i += 2) {
      guard();
      await Promise.all(jobs.slice(i, i + 2).map(async (j) => {
        const name = `${j.g.id}${j.auto ? ' (자동)' : ''}`;
        try {
          const clip = await generateFlowClip(j.prompt, cfg, j.firstFrame ? anchorImg : undefined);
          const fp = crypto.createHash('sha1').update(clip.buf).digest('hex').slice(0, 10);
          const path = `contents/${c.slug}/assets/flow-${j.g.id}-${fp}.mp4`;
          const url = (await uploadPublic(path, clip.buf, clip.mime)).split('?')[0];
          await db.from('content_assets').insert({ content_id: c.id, kind: 'video', path, url, name: `Flow ${j.mode} · ${j.g.id}.mp4`, mime: clip.mime, size: clip.buf.length, duration: clip.duration, note: `Flow ${j.auto ? '자동 ' : ''}${j.mode} · ${clip.model}\n${j.prompt.slice(0, 380)}`, step: 'design', created_by: 'worker' });
          const speak = j.mode === 'anchor';
          j.g.media = {
            ...(j.g.media || {}), url, kind: 'video', fit: 'cover', duration: clip.duration || 8,
            label: j.g.media?.label ?? (speak ? '' : '자료화면'),
            ...(speak ? { speak: true, volume: 1, dim: j.g.media?.dim ?? 0 } : {}),
            flow: { ...(j.g.media?.flow || {}), mode: j.mode, prompt: j.prompt, status: 'done', model: clip.model, at: new Date().toISOString() },
          };
          if (speak) j.g.hideLayout = true;
          ok++;
          rows.push({ kind: 'video', platform: 'gemini', model: clip.model, units: clip.duration || 8, unit: '초', ms: clip.ms });
          pr.log(`장면 ${name} Flow 영상 완료 — ${clip.duration ?? '?'}초 · ${(clip.ms / 1000).toFixed(0)}초 걸림`, 'flow');
        } catch (e: any) {
          if (!j.auto) j.g.media = { ...(j.g.media || {}), flow: { ...(j.g.media?.flow || {}), status: 'error', error: String(e.message).slice(0, 300), at: new Date().toISOString() } };
          rows.push({ kind: 'video', platform: 'gemini', model: cfg.model || cfg.backend, units: 0, unit: '초', ok: false, error: e.message });
          pr.log(`장면 ${name} Flow 영상 실패 → 자료 없이 진행: ${String(e.message).slice(0, 200)}`, 'flow', 'warn');
        }
        pr.step('flow', ((i + 2) / jobs.length) * 100);
      }));
    }
  } finally {
    clearInterval(beat);
  }
  // 편집기에도 보이게 디자인 저장 (다음 렌더 때 다시 만들지 않음)
  await db.from('contents').update({ design: c.design }).eq('id', c.id);
  await logUsage(rows, { contentId: c.id, step: 'render', task: 'flow_video' }).catch(() => {});
  await pr.done('flow', `${ok}/${jobs.length}개 생성`);
  return ok;
}
