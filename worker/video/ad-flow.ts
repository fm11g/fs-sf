/**
 * 광고 장면 영상 — Flow 엔진(Gemini Omni)으로 사진을 움직이거나 새 장면을 만듦. 사이트 · 렌더 워커 공용 (순수 fetch)
 */
import { flowCfgOf, generateFlowClip, type FlowClip, type FlowImage } from './flow-core';
import { sceneSec, type AdScene, type AdSpec } from './ad-core';

/** 720p 초당 단가(USD) 기준 해상도별 — 화면의 예상 비용 (2026-12 확인, 실제 청구는 Google 기준) */
export const FLOW_USD: Record<string, number> = { '360p': 0.023, '720p': 0.07, '1080p': 0.104 };
export const clipSec = (s: AdScene) => Math.max(3, Math.min(15, Math.ceil(sceneSec(s))));
export const flowJobs = (p: AdSpec) => p.scenes.filter((s) => s.type === 'media' && s.flow?.status === 'queued');

const NO_TEXT = 'No on-screen text, captions, readable signs, logos, watermarks, numbers, flags or banknotes anywhere in the frame.';
/** 실제 보도 화면처럼 보이지 않게 방송 스튜디오 · 앵커 표현은 넣지 않음 */
export function adFlowPrompt(s: AdScene, sec: number, tags: 'start' | 'style' | '', style = ''): string {
  const what = s.flow?.visual?.trim() || `A realistic everyday scene at a Korean small or mid-sized company that illustrates this line: "${s.narration.replace(/"/g, '')}"`;
  return [
    tags === 'start' ? '<FIRST_FRAME> Start exactly from this image and bring it to life. Keep the same people, faces, clothing, objects, setting, colors and composition as the image.' : '',
    `[FORMAT] Horizontal 16:9, ${sec} seconds, photorealistic commercial footage, one continuous shot, no cuts.`,
    `[SCENE] ${what}`,
    tags === 'style' ? 'Use <IMAGE_REF_0> as the reference for the setting, subjects, color and mood, but compose a new shot.' : '',
    '[PEOPLE] Any people are Korean adults behaving naturally; nobody talks to the camera.',
    '[CAMERA] Slow, smooth push-in or gentle dolly. Keep the main subject in the upper two thirds; the lower third will be covered by a caption bar.',
    `[MOTION] [0-${sec}s] natural, continuous movement from the first to the last second; no freeze, no sudden change.`,
    '[AUDIO] Quiet ambient sound only. No music, no speech.',
    `[NO TEXT] ${NO_TEXT}`,
    '[AVOID] distorted hands or faces, flicker, morphing objects, cartoon or CGI look, television studio, news anchor.',
    style ? `[STYLE] ${style}` : '',
  ].filter(Boolean).join('\n');
}

async function image(url: string): Promise<FlowImage> {
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`참고 이미지를 읽지 못했습니다 (${r.status})`);
  const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
  if (!/^image\/(png|jpe?g|webp)$/.test(mime)) throw new Error('참고 이미지는 JPG · PNG · WEBP 만 됩니다');
  return { data: Buffer.from(await r.arrayBuffer()).toString('base64'), mime };
}

/** 장면 하나 생성. site = 기본 틀 파일(/ads/…)을 읽을 때 붙일 사이트 주소 */
export async function makeAdClip(s: AdScene, settings: any, key: string, site: string): Promise<FlowClip & { prompt: string }> {
  const u = s.flow?.image || '', img = u ? await image(u.startsWith('/') ? site.replace(/\/$/, '') + u : u) : undefined;
  const sec = clipSec(s), prompt = adFlowPrompt(s, sec, img ? s.flow?.role || 'start' : '', settings?.flow_style || '');
  const clip = await generateFlowClip(prompt, { ...flowCfgOf(settings, key), aspect: '16:9', seconds: Math.min(8, sec) }, img);
  return { ...clip, prompt };
}
/** 렌더하는 동안 편집기에서 고친 내용(now)은 지키고, 새로 만든 음성 · 영상만 옮김 */
export function mergeBuilt(now: AdSpec, built: AdSpec, same: (a: AdScene, b: AdScene) => boolean): AdSpec {
  for (const s of now.scenes) {
    const r = built.scenes.find((x) => x.id === s.id);
    if (!r) continue;
    if (r.audio && s.audio?.fp !== 'upload' && same(s, r) && (!s.say || s.say.src !== s.narration || s.say.t === r.say?.t)) { s.audio = r.audio; if (r.say) s.say = r.say; }
    if (s.flow?.status === 'queued' && r.flow && r.flow.status !== 'queued') { s.flow = r.flow; if (r.media) s.media = r.media; }
  }
  return now;
}
