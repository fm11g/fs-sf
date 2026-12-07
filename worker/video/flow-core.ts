/**
 * Flow 영상 (Google Flow 와 같은 엔진 — Gemini API 의 영상 생성 모델) — 공장(Vercel)과 렌더 워커가 함께 씀 (순수 fetch)
 *
 *  모드
 *   broll   자료화면 — 장면 내용에 맞는 실사 영상 (무음 배경 · 글자 없음)
 *   anchor  AI 아나운서 — 이 장면 대사를 아나운서가 직접 말함 (영상 속 목소리 사용 · 이 장면은 TTS 생략)
 *   custom  직접 쓴 프롬프트 그대로
 *
 *  엔진
 *   omni  gemini-omni-1.1-flash  POST /v1beta/interactions          (기본 · Veo 3.1 프리뷰 종료 후 대체 모델)
 *   veo   veo-3.x-…              POST /v1beta/models/{m}:predictLongRunning → 작업 조회 → 영상 받기
 *  둘 다 GEMINI_API_KEY (결제 등록된 프로젝트 필요 · 무료 등급 없음)
 */

export type FlowMode = 'broll' | 'anchor' | 'custom';
export type FlowBackend = 'omni' | 'veo';
export const FLOW_MODES: [FlowMode, string, string][] = [
  ['broll', '자료화면', '장면 내용에 맞는 실사 영상 · 배경으로 깔림 · 소리 없음'],
  ['anchor', 'AI 아나운서', '아나운서가 이 장면 대사를 직접 말함 · 영상 속 목소리 사용 (이 장면은 AI 목소리 생략)'],
  ['custom', '직접 입력', '프롬프트를 그대로 사용'],
];
export const FLOW_DEFAULT_MODEL: Record<FlowBackend, string> = { omni: 'gemini-omni-1.1-flash', veo: 'veo-3.0-generate-001' };
export const FLOW_OPEN_URL = 'https://labs.google/fx/tools/flow';

/** 한국어 말 속도 — 공백 포함 초당 약 5.4자 (8초 ≈ 43자) */
export const FLOW_CHARS_PER_SEC = 5.4;
export const maxCharsFor = (sec: number) => Math.floor(sec * FLOW_CHARS_PER_SEC);

export const DEFAULT_ANCHOR =
  'A Korean female news anchor in her early 30s, neat shoulder-length black hair, light gray tailored suit, white blouse, small lapel microphone, ' +
  'standing in a modern navy-and-teal television news studio with soft blurred monitors behind her';
export const DEFAULT_VOICE =
  'Bright, warm mid-high female voice, confident and trustworthy news-briefing tone, clear standard Seoul Korean pronunciation, ' +
  'phrases separated by short natural pauses, sentence endings fall calmly (never rising), clean close-mic studio sound with no reverb';

const NO_TEXT = 'No on-screen text, captions, subtitles, readable signs, logos, watermarks, numbers, flags or banknotes anywhere in the frame.';
const NEGATIVE = 'Avoid: distorted hands or fingers, warped or changing faces, flicker, morphing objects, jump cuts, text artifacts, cartoon or CGI look, oversaturated colors.';

export type FlowPromptIn = {
  mode: FlowMode;
  seconds?: number;            // 기본 8
  narration?: string;          // 장면 대사 (anchor 가 그대로 말함)
  headline?: string; kicker?: string; sub?: string; topic?: string;
  visual?: string;             // 자료화면 장면 묘사 (영문 권장 · 비우면 제목·주제로 조립)
  anchorLook?: string; voice?: string; style?: string;
  firstFrame?: boolean;        // 기준 이미지(아나운서 사진)로 시작
};

/** Flow · Gemini 공용 프롬프트 (사용자의 Flow 고정 템플릿과 같은 블록 구조: 형식 → 피사체 → 카메라 → 연기 → 대사 → 소리 → 글자 금지 → 시간표 → 금지) */
export function buildFlowPrompt(o: FlowPromptIn): string {
  const sec = o.seconds || 8;
  const style = o.style?.trim() ? `\n[EXTRA STYLE] ${o.style.trim()}` : '';
  if (o.mode === 'anchor') {
    const text = String(o.narration || '').replace(/\s+/g, ' ').replace(/"/g, '').trim();
    return [
      `[FORMAT] Vertical 9:16, ${sec} seconds, photorealistic Korean television news broadcast, single continuous shot.`,
      `[SUBJECT] ${o.firstFrame ? 'The exact person shown in <FIRST_FRAME>, same face, hair and outfit. ' : ''}${o.anchorLook?.trim() || DEFAULT_ANCHOR}. Medium shot from the waist up, centered, looking directly into the camera.`,
      `[IDENTITY LOCK] Keep the same face, hairstyle, makeup and outfit for the entire clip. Do not change age, ethnicity or clothing.`,
      `[CAMERA] Locked-off tripod shot. Only a very slow, subtle digital push-in. No pans, no cuts, no handheld shake.`,
      `[PERFORMANCE] Calm, trustworthy announcer delivery. Hands loosely together at the waist, minimal gestures, natural blinking, lips precisely synced to the Korean dialogue.`,
      `[DIALOGUE] She says in Korean: "${text}"`,
      `[VOICE] ${o.voice?.trim() || DEFAULT_VOICE}.`,
      `[AUDIO] Voice only. No background music, no sound effects, no audience.`,
      `[NO TEXT] ${NO_TEXT}`,
      `[TIMELINE] 0.0–0.4s neutral expression; starts speaking at about 0.4s; finishes the line by ${(sec - 0.6).toFixed(1)}s; holds a gentle, still smile to the end.`,
      `[NEGATIVE] ${NEGATIVE}`,
    ].join('\n') + style;
  }
  const scene = o.visual?.trim()
    || `A realistic scene that visually illustrates this Korean small-business policy-finance news: "${[o.kicker, o.headline, o.sub].filter(Boolean).join(' — ').replace(/\n/g, ' ')}"${o.topic ? ` (topic: ${o.topic})` : ''}. Show a concrete place and action (e.g. a factory line, a shop owner reviewing documents, a government support office, a business meeting) rather than abstract graphics.`;
  return [
    `[FORMAT] Vertical 9:16, ${sec} seconds, photorealistic documentary B-roll for a Korean news short, single continuous shot.`,
    `[SCENE] ${scene}`,
    `[PEOPLE] If people appear they are Korean adults behaving naturally; nobody talks to the camera; faces are not the focus.`,
    `[CAMERA] Smooth slow push-in or gentle dolly, perfectly stable, no cuts, no fast motion.`,
    `[LOOK] Natural soft light, clean modern Korean setting, muted navy and teal tones, shallow depth of field, cinematic but realistic.`,
    `[AUDIO] Subtle ambient room tone only. No music, no voice, no narration.`,
    `[NO TEXT] ${NO_TEXT}`,
    `[NEGATIVE] ${NEGATIVE}`,
  ].join('\n') + style;
}

/** 대사가 길이에 맞는지 (anchor) */
export function dialogueCheck(text: string, sec = 8) {
  const n = String(text || '').trim().length, max = maxCharsFor(sec);
  return { n, max, ok: n <= max, msg: n <= max ? `${n}/${max}자` : `${n}/${max}자 — ${sec}초에 다 말하지 못할 수 있습니다 (대사를 줄이거나 장면을 나누세요)` };
}

/* ------------------------------------------------------------------ */
/*  생성                                                               */
/* ------------------------------------------------------------------ */
export type FlowCfg = { key: string; backend?: FlowBackend; model?: string; resolution?: string; aspect?: '9:16' | '16:9'; seconds?: number; timeoutMs?: number };
export type FlowImage = { data: string; mime: string }; // base64
export type FlowClip = { buf: Buffer; mime: string; model: string; backend: FlowBackend; ms: number; duration: number | null };

const G = 'https://generativelanguage.googleapis.com/v1beta';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function errText(r: Response) {
  const t = await r.text().catch(() => '');
  try { const j = JSON.parse(t); return String(j.error?.message || j.message || t).slice(0, 400); } catch { return t.slice(0, 400); }
}
/** 오류 → 한국어 해결 안내 */
export function flowHint(status: number, msg: string) {
  if (status === 400 && /api key/i.test(msg)) return 'GEMINI_API_KEY 가 올바르지 않습니다 — [연결·키] 확인';
  if (status === 403 || /billing|paid|free tier|permission/i.test(msg)) return '결제가 등록된 Google AI Studio 프로젝트의 키가 필요합니다 (영상 모델은 무료 등급 없음)';
  if (status === 404 || /not found|is not supported/i.test(msg)) return '모델 이름을 찾을 수 없습니다 — [설정 › Flow 영상]에서 모델을 확인 (기본 gemini-omni-1.1-flash)';
  if (status === 429 || /quota|rate/i.test(msg)) return '사용량 한도 초과 — 잠시 뒤 다시 시도하거나 AI Studio 에서 한도 확인';
  if (/safety|blocked|policy|filter/i.test(msg)) return '안전 필터에 걸렸습니다 — 실존 인물·브랜드·민감한 표현을 빼고 다시 시도';
  return '';
}
class FlowError extends Error {
  constructor(public status: number, msg: string) { super(`${msg}${flowHint(status, msg) ? ` → ${flowHint(status, msg)}` : ''}`); }
}

/** 응답 어디에 있든 영상(data 또는 uri)을 찾음 */
function findVideo(x: any, depth = 0): { data?: string; uri?: string; mime?: string } | null {
  if (!x || typeof x !== 'object' || depth > 8) return null;
  const mime = x.mime_type || x.mimeType;
  if ((x.type === 'video' || /^video\//.test(String(mime || ''))) && (x.data || x.uri || x.bytesBase64Encoded)) return { data: x.data || x.bytesBase64Encoded, uri: x.uri, mime };
  if (x.video && (x.video.uri || x.video.bytesBase64Encoded || x.video.data)) return { data: x.video.bytesBase64Encoded || x.video.data, uri: x.video.uri, mime: x.video.mimeType || 'video/mp4' };
  for (const v of Array.isArray(x) ? x : Object.values(x)) { const f = findVideo(v, depth + 1); if (f) return f; }
  return null;
}
function blockReason(j: any): string {
  const s = JSON.stringify(j || {});
  const m = s.match(/"(?:raiMediaFilteredReasons|blockReason|finishReason|filtered_reason)"\s*:\s*(\[[^\]]*\]|"[^"]*")/);
  return m ? m[1].replace(/[[\]"]/g, '') : '';
}

async function download(uri: string, key: string, signal: AbortSignal) {
  const r = await fetch(uri, { headers: { 'x-goog-api-key': key }, redirect: 'follow', signal });
  if (!r.ok) throw new FlowError(r.status, `영상 받기 실패 ${r.status}: ${await errText(r)}`);
  return Buffer.from(await r.arrayBuffer());
}

async function omni(prompt: string, cfg: Required<Pick<FlowCfg, 'key' | 'model' | 'resolution' | 'aspect'>>, image: FlowImage | undefined, signal: AbortSignal) {
  const input = image ? [{ type: 'image', data: image.data, mime_type: image.mime }, { type: 'text', text: prompt }] : prompt;
  const body: any = { model: cfg.model, input, response_format: { type: 'video', aspect_ratio: cfg.aspect, resolution: cfg.resolution } };
  let r = await fetch(`${G}/interactions`, { method: 'POST', signal, headers: { 'x-goog-api-key': cfg.key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 400) {
    // 옵션 이름이 다른 버전이면 옵션 없이 한 번 더 (비율은 프롬프트에도 들어 있음)
    const m = await errText(r);
    if (!/api key/i.test(m)) { delete body.response_format; r = await fetch(`${G}/interactions`, { method: 'POST', signal, headers: { 'x-goog-api-key': cfg.key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
    else throw new FlowError(400, m);
  }
  if (!r.ok) throw new FlowError(r.status, `Gemini ${r.status}: ${await errText(r)}`);
  let j: any = await r.json();
  // 백그라운드로 돌아오면 끝날 때까지 조회
  for (let i = 0; i < 120 && !findVideo(j) && j?.id; i++) {
    const st = String(j.status || '');
    if (/fail|cancel|error|complete|succeed/i.test(st)) break;
    await sleep(5000);
    const g = await fetch(`${G}/interactions/${encodeURIComponent(j.id)}`, { headers: { 'x-goog-api-key': cfg.key }, signal });
    if (!g.ok) throw new FlowError(g.status, `Gemini 조회 ${g.status}: ${await errText(g)}`);
    j = await g.json();
  }
  return j;
}

async function veo(prompt: string, cfg: Required<Pick<FlowCfg, 'key' | 'model' | 'resolution' | 'aspect' | 'seconds'>>, image: FlowImage | undefined, signal: AbortSignal) {
  const inst: any = { prompt };
  if (image) inst.image = { inlineData: { mimeType: image.mime, data: image.data } };
  const params: any = { aspectRatio: cfg.aspect, resolution: cfg.resolution, durationSeconds: cfg.seconds, personGeneration: image ? 'allow_adult' : 'allow_all' };
  const post = (p: any) => fetch(`${G}/models/${encodeURIComponent(cfg.model)}:predictLongRunning`, { method: 'POST', signal, headers: { 'x-goog-api-key': cfg.key, 'content-type': 'application/json' }, body: JSON.stringify({ instances: [inst], parameters: p }) });
  let r = await post(params);
  if (r.status === 400) { const m = await errText(r); if (/api key/i.test(m)) throw new FlowError(400, m); r = await post({ aspectRatio: cfg.aspect }); }
  if (!r.ok) throw new FlowError(r.status, `Veo ${r.status}: ${await errText(r)}`);
  let op: any = await r.json();
  for (let i = 0; !op.done && i < 120; i++) {
    await sleep(5000);
    const g = await fetch(`${G}/${op.name}`, { headers: { 'x-goog-api-key': cfg.key }, signal });
    if (!g.ok) throw new FlowError(g.status, `Veo 조회 ${g.status}: ${await errText(g)}`);
    op = await g.json();
  }
  if (op.error) throw new FlowError(400, `Veo: ${op.error.message || JSON.stringify(op.error).slice(0, 200)}`);
  return op;
}

/** mp4 길이(초) — moov/mvhd 를 직접 읽음 (ffprobe 없이) */
export function mp4Duration(buf: Buffer): number | null {
  const i = buf.indexOf('mvhd');
  if (i < 4) return null;
  const v = buf[i + 4];
  try {
    if (v === 1) { const ts = buf.readUInt32BE(i + 24); const d = Number(buf.readBigUInt64BE(i + 28)); return ts ? Number((d / ts).toFixed(2)) : null; }
    const ts = buf.readUInt32BE(i + 16); const d = buf.readUInt32BE(i + 20); return ts ? Number((d / ts).toFixed(2)) : null;
  } catch { return null; }
}

/** 영상 한 편 생성 → mp4 Buffer */
export async function generateFlowClip(prompt: string, cfg: FlowCfg, image?: FlowImage): Promise<FlowClip> {
  if (!cfg.key || cfg.key.length < 10) throw new FlowError(400, 'GEMINI_API_KEY 가 없습니다 — [연결·키 › 오늘의 정책자금 사이트]');
  const backend: FlowBackend = cfg.backend === 'veo' ? 'veo' : 'omni';
  const model = String(cfg.model || '').trim() || FLOW_DEFAULT_MODEL[backend];
  const c = { key: cfg.key, model, resolution: cfg.resolution || '720p', aspect: cfg.aspect || '9:16', seconds: cfg.seconds || 8 } as const;
  const signal = AbortSignal.timeout(cfg.timeoutMs || 280_000);
  const t0 = Date.now();
  const j = backend === 'veo' ? await veo(prompt, c, image, signal) : await omni(prompt, c, image, signal);
  const v = findVideo(j);
  if (!v) throw new FlowError(422, `영상이 만들어지지 않았습니다${blockReason(j) ? ` (${blockReason(j)})` : ''} — 안전 필터 또는 일시 오류일 수 있습니다`);
  const buf = v.data ? Buffer.from(v.data, 'base64') : await download(v.uri!, cfg.key, signal);
  if (buf.length < 2_000) throw new FlowError(422, '받은 영상이 비어 있습니다');
  return { buf, mime: v.mime && /^video\//.test(v.mime) ? v.mime : 'video/mp4', model, backend, ms: Date.now() - t0, duration: mp4Duration(buf) };
}

/** 설정값 → 생성 옵션 */
export function flowCfgOf(s: any, key: string): FlowCfg {
  return { key, backend: s?.flow_backend === 'veo' ? 'veo' : 'omni', model: s?.flow_model || '', resolution: s?.flow_resolution || '720p', aspect: '9:16', seconds: 8 };
}
