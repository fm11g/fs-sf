/**
 * 광고 틀 — 순수 모듈 (관리자 편집기 · API · 렌더 워커 공용).
 * 화면은 worker/video/Ad.tsx, 저장은 ad_projects.spec
 */
/** x · y = 보이는 부분(0~100%, 50이 가운데), z = 확대, fit = contain 이면 잘리지 않게 전체 표시 */
export type AdMedia = { url: string; kind: 'image' | 'video'; name?: string; duration?: number | null; x?: number; y?: number; z?: number; fit?: 'cover' | 'contain'; ai?: boolean };
/** AI 영상 요청 · 결과. role start = 이 사진이 그대로 움직임, style = 분위기만 참고해 새 장면 */
export type AdFlow = { status: 'queued' | 'done' | 'failed'; visual: string; image?: string; role?: 'start' | 'style'; error?: string };
export type AdRef = { url: string; name?: string; role: 'start' | 'style' };
/** 화면 요소 위치(기본 자리에서 몇 px) · 배율 */
/** 영상 화면에는 넣지 않고, AI 가 광고 본문 · 대사를 쓸 때 지키는 사실 */
export const AD_FACTS = '정부 · 공공기관이 아닌 민간 상담 연결 플랫폼이며, 지원 여부는 심사로 결정됨';
export type AdPart = 'title' | 'panel' | 'cap' | 'logo';
export type AdPos = { x: number; y: number; s: number };
/** 글자 종류별 폰트('' = 제목 · 본문 기본 폰트를 따름) · 굵기 · 크기 */
export type AdRole = 'title' | 'cap' | 'low' | 'logo' | 'panel';
export type AdType = { f: string; w: number; s: number };
export type AdAudio = { url: string; duration: number; fp: string };       // fp = 대사+목소리 지문, 'upload' = 직접 올린 음성
export type AdRow = { a?: string; b?: string; c?: string; d?: string; n?: number };
export type AdSceneType = 'media' | 'bars' | 'cards' | 'dates' | 'text';
export type AdScene = {
  id: string; type: AdSceneType; media?: AdMedia | null; narration: string; audio?: AdAudio | null; dur?: number;
  low?: string; caps?: string; c1?: string; c2?: string; head?: string; rows?: AdRow[]; stamp?: string; src?: string; body?: string; flow?: AdFlow | null;
  /** auto = 대사가 바뀌면 화면도 AI 가 맞춤, made = 지금 화면을 구성할 때의 대사 */
  auto?: boolean; made?: string;
  /** 읽기 대본. src = 이 원고를 쓸 때의 대사 (대사가 바뀌면 다시 씀) */
  say?: { src: string; t: string } | null;
};
export type AdVoice = { voice_id?: string; fish_voice_name?: string; tts_model?: string; tts_speed?: number; /** Claude 가 읽기 대본을 쓴 뒤 음성을 만듦 */ read?: boolean };
export type AdSpec = {
  font: { title: string; body: string }; ink: string; line: string;
  title: { t: string; c: string; s: number }[];
  tag: { on: boolean; t: string; c: string }; badge: { t: string; c1: string; c2: string };
  bg: { type: 'color' | 'media'; c1: string; c2: string; c3: string; pat: 'wave' | 'dots' | 'grid' | 'none'; media?: AdMedia | null; dim: number };
  logo: { mode: 'text' | 'image' | 'both'; t: string; url?: string; s: number; mark: boolean; plate?: boolean };
  cap: { on: boolean; s: number }; bgm: { url?: string; name?: string; v: number };
  voice: AdVoice; targets?: string; scenes: AdScene[];
  layout: Record<AdPart, AdPos>; type: Record<AdRole, AdType>; ls: number;
  refs: AdRef[];
};
export type AdProps = { spec: AdSpec };

export const AD_FPS = 30;
export const AD_PAD = 0.3;
export const AD_MAX_SEC = 90;
export const AD_TYPES: [AdSceneType, string][] = [['media', '사진 · 영상'], ['bars', '막대 비교'], ['cards', '숫자 카드'], ['dates', '일정 카드'], ['text', '큰 글자']];

function P0(): AdPos { return { x: 0, y: 0, s: 1 }; }
/** 기본 목소리: 신뢰감 있는 여성 앵커 (Fish Audio 공개 목소리) */
export const ANCHOR_VOICE: AdVoice = { voice_id: '22430400eebf4c6a92b31ddf466f5157', fish_voice_name: '여자 앵커', tts_model: 's3-pro', tts_speed: 1, read: true };
/** 기본 틀: 연 매출 4억 이상 중소기업 · 2027년 정책자금 (숫자 출처: 중소벤처기업부 2026.12.22 발표) */
export const DEFAULT_AD: AdSpec = {
  font: { title: 'Pretendard', body: 'Pretendard' }, ink: '#ffffff', line: '#27a9ff',
  title: [{ t: '연 매출 4억 이상 중소기업', c: '#27f0ff', s: 83 }, { t: '2027년 정책자금', c: '#ffee1f', s: 117 }, { t: '상담 접수', c: '#ffee1f', s: 117 }],
  tag: { on: true, t: '2027 정책자금 안내', c: '#e5162d' }, badge: { t: '정책자금/안내', c1: '#123fd0', c2: '#17a5f5' },
  bg: { type: 'color', c1: '#0a2466', c2: '#06153c', c3: '#1c55c8', pat: 'wave', media: null, dim: 35 },
  logo: { mode: 'text', t: '오늘의 정책자금', url: '', s: 66, mark: true }, cap: { on: true, s: 45 },
  bgm: { url: '', name: '', v: 12 },
  voice: { ...ANCHOR_VOICE },
  targets: '', ls: -3, refs: [],
  layout: { title: P0(), panel: P0(), cap: P0(), logo: P0() },
  type: { title: { f: '', w: 900, s: 1 }, cap: { f: '', w: 700, s: 1 }, low: { f: '', w: 800, s: 46 }, logo: { f: '', w: 900, s: 1 }, panel: { f: '', w: 0, s: 1 } },
  scenes: [
    { id: 'a1', type: 'media', media: { url: '/ads/i1.jpg', kind: 'image', name: '기본 상담 사진' }, narration: '대표님, 주목해 주세요. 연 매출 4억 이상 중소기업이라면,', low: '연 매출 4억 이상 중소기업 상담 접수', caps: '대표님, 주목해 주세요\n연 매출 4억 이상 중소기업이라면' },
    { id: 'a2', type: 'media', media: { url: '/ads/i2.jpg', kind: 'image', name: '기본 공장 사진' }, narration: '2027년 정책자금 신청이 1월 4일부터 시작됩니다.', low: '2027년 정책자금, 1월 4일 신청 시작', caps: '2027년 정책자금 신청이 / 1월 4일부터 시작됩니다' },
    { id: 'a3', type: 'bars', narration: '내년 중소기업 정책자금은 총 5조 2,506억 원. 올해보다 18.5% 늘어난 규모입니다.', low: '', c1: '#f6f9fd', c2: '#dbe7f5', head: '중소기업 정책자금 공급 규모', rows: [{ a: '2026년', b: '4조 4,313억', n: 4.4313 }, { a: '2027년', b: '5조 2,506억 원', n: 5.2506 }], stamp: '18.5% 증가', src: '자료: 중소벤처기업부(2026.12.22)', caps: '내년 중소기업 정책자금은 / 총 5조 2,506억 원\n올해보다 18.5% 늘어난 규모입니다' },
    { id: 'a4', type: 'cards', narration: '창업기업, 성장기업, 재도약기업까지. 회사 상황에 따라 신청할 수 있는 자금이 다릅니다.', low: '기업 상황별로 신청 자금이 다르다', c1: '#3d9fd0', c2: '#b9dfec', head: '', rows: [{ a: '창업기업', b: '1조 6,900억' }, { a: '성장기업', b: '1조 4,900억' }, { a: '재도약기업', b: '6,900억' }], caps: '창업기업, 성장기업, 재도약기업까지\n회사 상황에 따라 / 신청할 수 있는 자금이 다릅니다' },
    { id: 'a5', type: 'dates', narration: '서울과 지방은 1월 4일과 5일, 경기와 인천은 1월 6일과 7일에 신청을 받습니다.', low: '', c1: '#f6f9fd', c2: '#dbe7f5', head: '2027년 1월 신청 일정', rows: [{ a: '서울 · 지방', b: '1월', c: '4 – 5일', d: '월·화요일' }, { a: '경기 · 인천', b: '1월', c: '6 – 7일', d: '수·목요일' }], src: '신청처: 중소벤처기업진흥공단 누리집 · 이후 매월 초 접수 예정', caps: '서울과 지방은 1월 4일과 5일\n경기와 인천은 1월 6일과 7일에 / 신청을 받습니다' },
    { id: 'a6', type: 'media', media: { url: '/ads/i3.jpg', kind: 'image', name: '기본 상담 사진' }, narration: '우리 회사에 맞는 자금이 궁금하다면, 오늘의 정책자금에서 상담을 신청해 보세요.', dur: 0, low: '우리 회사에 맞는 자금, 상담으로 확인', caps: '우리 회사에 맞는 자금이 궁금하다면\n오늘의 정책자금에서 / 상담을 신청해 보세요' },
  ],
};

export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const newSceneId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** 대사 + 목소리 → 지문. 하나라도 바뀌면 음성을 새로 만듦 */
export function voiceFp(text: string, v: AdVoice = {}) {
  const s = [text.trim(), v.voice_id || '', v.tts_model || '', v.tts_speed || 1].join('|') + (v.read ? '|r' : '');
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (Math.imul(a, 33) ^ c) >>> 0; b = (Math.imul(b, 31) + c) >>> 0; }
  return a.toString(36) + b.toString(36);
}
/** 음성 합성에 보낼 글: 읽기 대본이 지금 대사 것이면 그것, 아니면 '' */
export const sayOf = (s: AdScene, v: AdVoice) => (v.read && s.say?.src === s.narration ? s.say.t.trim() : '');
/** 이 장면 음성을 (다시) 만들어야 하는지 */
export const needsVoice = (s: AdScene, v: AdVoice) => !!s.narration?.trim() && s.audio?.fp !== 'upload' && s.audio?.fp !== voiceFp(s.narration, v);

/** 음성이 없을 때 길이 추정: 공백 제외 초당 약 5.8자 */
export const speechSec = (t?: string) => ((t || '').replace(/\s/g, '').length / 5.8);
/** 장면 길이(초): 직접 지정 > 음성 > 추정 > 4초. 음성보다 짧게는 안 됨(말이 잘리지 않게) */
export function sceneSec(s: AdScene) {
  const voice = s.audio?.url ? s.audio.duration + AD_PAD : s.narration?.trim() ? speechSec(s.narration) + AD_PAD : 0;
  return Math.max(1, voice, Number(s.dur) > 0 ? Number(s.dur) : voice ? 0 : 4);
}
export function adTimeline(spec: AdSpec) {
  let from = 0;
  const scenes = spec.scenes.map((s) => { const len = Math.max(30, Math.round(sceneSec(s) * AD_FPS)); const r = { s, from, len }; from += len; return r; });
  return { scenes, frames: Math.max(30, from + Math.round(0.6 * AD_FPS)) };
}
export const adSec = (spec: AdSpec) => adTimeline(spec).frames / AD_FPS;

/** 자막: 한 줄에 하나, "/" 는 줄바꿈, "2.5 | 문구" 는 2.5초부터. 시간이 없으면 글자 수 비율로 나눔 */
export function capsOf(s: AdScene): { t: number; lines: string[] }[] {
  const span = s.audio?.url ? s.audio.duration : Math.max(1, sceneSec(s) - AD_PAD);
  const P = String(s.caps || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(/^([\d.]+)\s*\|\s*(.+)$/); return m ? { t: Number(m[1]), x: m[2] } : { t: null as number | null, x: l }; });
  const n = P.reduce((k, p) => k + p.x.length, 0) || 1;
  let c = 0;
  return P.map((p) => { const t = p.t ?? (c / n) * span; c += p.x.length; return { t, lines: p.x.split('/').map((x) => x.trim()).filter(Boolean) }; });
}

/** 글자 폭 추정으로 칸에 맞는 크기 (폰트가 달라도 넘치지 않게 여유 있게) */
export function fit(t: string | undefined, size: number, max: number) {
  let em = 0;
  for (const ch of String(t || '')) em += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u4e00-\u9fff]/.test(ch) ? 0.93 : /\s/.test(ch) ? 0.26 : /[.,·|:;'!]/.test(ch) ? 0.3 : 0.62;
  const w = em * size;
  return w > max ? Math.max(12, (size * max) / w) : size;
}

const str = (v: any, n: number, d = '') => (typeof v === 'string' ? v.slice(0, n) : d);
const num = (v: any, lo: number, hi: number, d: number) => (v !== '' && v != null && isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
const hex = (v: any, d: string) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d);
/** 영상에 쓸 수 있는 주소: 공장에 포함된 기본 파일 또는 https (로컬 개발용 127.0.0.1 허용) */
export const safeUrl = (v: any) => (/^((https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])[^\s"'<>\\]+|\/ads\/[\w.-]+)$/.test(String(v || '')) ? String(v) : '');
const media = (m: any): AdMedia | null => { const url = safeUrl(m?.url); return url ? { url, kind: m.kind === 'video' ? 'video' : 'image', name: str(m.name, 120), duration: m.duration ? num(m.duration, 0, 3600, 0) : null, x: num(m.x, 0, 100, 50), y: num(m.y, 0, 100, 50), z: num(m.z, 1, 4, 1), fit: m.fit === 'contain' ? 'contain' : 'cover', ...(m.ai ? { ai: true } : {}) } : null; };

/** 저장 · 렌더 전에 형태를 고정 (모르는 값은 버리고 범위를 맞춤) */
export function cleanSpec(x: any): AdSpec {
  const D = DEFAULT_AD, o = x && typeof x === 'object' ? x : {};
  const T: AdSceneType[] = AD_TYPES.map((t) => t[0]);
  const seen = new Set<string>();
  const src: any[] = Array.isArray(o.scenes) && o.scenes.length ? o.scenes.slice(0, 20) : clone(D.scenes);
  return {
    font: { title: str(o.font?.title, 40, D.font.title), body: str(o.font?.body, 40, D.font.body) }, ink: hex(o.ink, D.ink), line: hex(o.line, D.line),
    title: [0, 1, 2].map((i) => ({ t: str(o.title?.[i]?.t, 40, o.title ? '' : D.title[i].t), c: hex(o.title?.[i]?.c, D.title[i].c), s: num(o.title?.[i]?.s, 40, 170, D.title[i].s) })),
    tag: { on: o.tag?.on !== false, t: str(o.tag?.t, 30, D.tag.t), c: hex(o.tag?.c, D.tag.c) },
    badge: { t: str(o.badge?.t, 20, D.badge.t), c1: hex(o.badge?.c1, D.badge.c1), c2: hex(o.badge?.c2, D.badge.c2) },
    bg: { type: o.bg?.type === 'media' ? 'media' : 'color', c1: hex(o.bg?.c1, D.bg.c1), c2: hex(o.bg?.c2, D.bg.c2), c3: hex(o.bg?.c3, D.bg.c3), pat: ['wave', 'dots', 'grid', 'none'].includes(o.bg?.pat) ? o.bg.pat : 'wave', media: media(o.bg?.media), dim: num(o.bg?.dim, 0, 90, 35) },
    logo: { mode: ['image', 'both'].includes(o.logo?.mode) ? o.logo.mode : 'text', plate: !!o.logo?.plate, t: str(o.logo?.t, 30, D.logo.t), url: safeUrl(o.logo?.url), s: num(o.logo?.s, 30, 150, 66), mark: o.logo?.mark !== false },
    cap: { on: o.cap?.on !== false, s: num(o.cap?.s, 28, 72, 45) },
    bgm: { url: safeUrl(o.bgm?.url), name: str(o.bgm?.name, 80), v: num(o.bgm?.v, 0, 60, 12) },
    voice: { voice_id: str(o.voice?.voice_id, 64, o.voice ? '' : D.voice.voice_id), fish_voice_name: str(o.voice?.fish_voice_name, 80, o.voice ? '' : D.voice.fish_voice_name), tts_model: str(o.voice?.tts_model, 40), tts_speed: num(o.voice?.tts_speed, 0.7, 1.5, 1), ...(o.voice ? (o.voice.read ? { read: true } : {}) : { read: true }) },
    targets: str(o.targets, 1000), ls: num(o.ls, -10, 15, D.ls),
    refs: (Array.isArray(o.refs) ? o.refs : []).map((r: any) => ({ url: safeUrl(r?.url), name: str(r?.name, 120), role: r?.role === 'style' ? 'style' as const : 'start' as const })).filter((r: AdRef) => r.url).slice(0, 8),
    layout: Object.fromEntries((Object.keys(D.layout) as AdPart[]).map((k) => [k, { x: Math.round(num(o.layout?.[k]?.x, -1000, 1000, 0)), y: Math.round(num(o.layout?.[k]?.y, -1800, 1800, 0)), s: num(o.layout?.[k]?.s, 0.3, 2.5, 1) }])) as AdSpec['layout'],
    type: Object.fromEntries((Object.keys(D.type) as AdRole[]).map((k) => [k, { f: str(o.type?.[k]?.f, 40), w: num(o.type?.[k]?.w, 0, 900, D.type[k].w), s: k === 'low' ? num(o.type?.[k]?.s, 20, 80, 46) : num(o.type?.[k]?.s, 0.5, 1.8, 1) }])) as AdSpec['type'],
    scenes: src.map((s) => {
      let id = str(s?.id, 24).replace(/[^\w-]/g, '') || newSceneId();
      while (seen.has(id)) id = newSceneId();
      seen.add(id);
      const fl = s?.flow && ['queued', 'done', 'failed'].includes(s.flow.status) ? { status: s.flow.status, visual: str(s.flow.visual, 900), image: safeUrl(s.flow.image), role: s.flow.role === 'style' ? 'style' as const : 'start' as const, ...(s.flow.error ? { error: str(s.flow.error, 300) } : {}) } : null;
      const au = s?.audio && safeUrl(s.audio.url) ? { url: safeUrl(s.audio.url), duration: num(s.audio.duration, 0.1, 120, 1), fp: str(s.audio.fp, 40) } : null;
      return {
        id, type: T.includes(s?.type) ? s.type : 'media', media: media(s?.media), narration: str(s?.narration, 300), audio: au, dur: num(s?.dur, 0, 30, 0),
        low: str(s?.low, 50), caps: str(s?.caps, 600), c1: hex(s?.c1, '#f6f9fd'), c2: hex(s?.c2, '#dbe7f5'), head: str(s?.head, 50), stamp: str(s?.stamp, 20), src: str(s?.src, 80), body: str(s?.body, 200), flow: fl, ...(s?.say?.t ? { say: { src: str(s.say.src, 300), t: str(s.say.t, 600) } } : {}), ...(s?.auto ? { auto: true } : {}), ...(s?.made ? { made: str(s.made, 300) } : {}),
        rows: (Array.isArray(s?.rows) ? s.rows : []).slice(0, 3).map((r: any) => ({ a: str(r?.a, 20), b: str(r?.b, 24), c: str(r?.c, 16), d: str(r?.d, 20), n: num(r?.n, 0, 1e12, 0) })),
      } as AdScene;
    }),
  };
}

// ── 위치 ─────────────────────────────────────────────────────────────
/** 로고 이미지 높이 */
export const logoH = (p: AdSpec) => Math.min(150, p.logo.s * 1.7);
export const AD_PARTS: [AdPart, string][] = [['panel', '영상 화면'], ['title', '제목'], ['cap', '자막'], ['logo', '로고']];
type Rect = { x: number; y: number; w: number; h: number };
/** 요소의 기본 자리 (1080×1920). 확대 · 축소는 이 칸의 가운데 기준 */
export function baseRect(p: AdSpec, k: AdPart): Rect {
  if (k === 'title') { const h = p.title.filter((l) => l.t).reduce((a, l) => a + l.s * 1.17, 0); return { x: 40, y: 417 - h / 2, w: 1000, h }; }
  if (k === 'panel') return { x: 0, y: 642, w: 1080, h: 640 };
  if (k === 'cap') return { x: 40, y: 1368 - p.cap.s * 1.35, w: 1000, h: p.cap.s * 2.7 };
  { const h = p.logo.mode !== 'text' && p.logo.url ? logoH(p) : p.logo.s * 1.2; return { x: 190, y: 1500 - h / 2, w: 700, h }; }
}
/** 이동 · 배율을 적용한 실제 자리 */
export function partRect(p: AdSpec, k: AdPart): Rect {
  const b = baseRect(p, k), l = p.layout[k], w = b.w * l.s, h = b.h * l.s;
  return { x: b.x + b.w / 2 + l.x - w / 2, y: b.y + b.h / 2 + l.y - h / 2, w, h };
}
/** 릴스 광고 안전 영역: 위 14%, 아래 35%, 좌우 6% 는 앱 화면에 가려질 수 있음 (Meta 광고 가이드) */
export const SAFE: Rect = { x: 65, y: 269, w: 950, h: 979 };
/** 안전 영역을 벗어난 글자 요소 (영상 화면은 배경처럼 걸쳐도 되지만 안의 글자 때문에 함께 확인) */
export function unsafeParts(p: AdSpec): string[] {
  const on = (k: AdPart) => (k === 'cap' ? p.cap.on : k === 'title' ? p.title.some((t) => t.t) : true);
  return AD_PARTS.filter(([k]) => on(k)).filter(([k]) => { const r = partRect(p, k); return r.y < SAFE.y - 2 || r.y + r.h > SAFE.y + SAFE.h + 2; }).map(([, n]) => n);
}
export const LAYOUT_BASE: AdSpec['layout'] = clone(DEFAULT_AD.layout);
/** 릴스 · 쇼츠 광고 안전 배치: 요소를 안전 영역 안에 위에서부터 차곡차곡 */
export function safeLayout(p: AdSpec): AdSpec['layout'] {
  const out = clone(LAYOUT_BASE), put = (k: AdPart, top: number, s: number, left?: number) => { const b = baseRect(p, k); out[k] = { s, y: Math.round(top + (b.h * s) / 2 - (b.y + b.h / 2)), x: left == null ? 0 : Math.round(left + (b.w * s) / 2 - (b.x + b.w / 2)) }; return top + b.h * s; };
  const th = baseRect(p, 'title').h;
  let y = put('title', 284, Math.min(0.66, 246 / Math.max(1, th))) + 14;
  const cs = Math.min(0.8, 98 / baseRect(p, 'cap').h), ls = Math.min(0.75, 56 / baseRect(p, 'logo').h);
  const rest = baseRect(p, 'cap').h * cs + baseRect(p, 'logo').h * ls + 22;
  y = put('panel', y, Math.min(0.88, (SAFE.y + SAFE.h - y - rest) / 640)) + 6;
  y = put('cap', y, cs) + 8; put('logo', y, ls);
  return out;
}

// ── 대본 ─────────────────────────────────────────────────────────────
export type Seg = { start: number; end: number; text: string };
/** 음성 인식 조각 → 장면 단위 줄 (문장이 끝나거나 쉬는 곳에서 나누고, 짧은 문장은 묶음) */
export function segsToLines(segs: Seg[], max = 58): string[] {
  const sent: string[] = []; let cur = '', end = 0;
  for (const s of segs) {
    const t = s.text.trim(); if (!t) continue;
    if (cur && s.start - end > 0.9) { sent.push(cur); cur = ''; }
    cur = cur ? `${cur} ${t}` : t; end = s.end || s.start;
  }
  if (cur) sent.push(cur);
  const parts = sent.flatMap((x) => x.match(/[^.?!…]+(?:[.?!…]+(?=\s|$)|[.](?=\d)[^.?!…]*)*[.?!…]*/g) || [x]).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) { const l = out[out.length - 1]; if (l && (l + p).replace(/\s/g, '').length <= max * 0.75) out[out.length - 1] = `${l} ${p}`; else out.push(...wrapWords(p, max)); }
  return out;
}
/** 너무 긴 문장은 띄어쓰기에서 나눔 */
function wrapWords(t: string, max: number): string[] {
  if (t.length <= max) return [t];
  max = Math.min(max, Math.ceil(t.length / Math.ceil(t.length / max)) + 5); // 마지막 줄에 한 단어만 남지 않게 고르게
  const out: string[] = []; let c = '';
  for (const w of t.split(/\s+/)) { if (c && (c + ' ' + w).length > max) { out.push(c); c = w; } else c = c ? `${c} ${w}` : w; }
  if (c) out.push(c);
  return out;
}
/** 대사 → 자막 (한 화면 최대 두 줄) */
export function autoCaps(raw: string): string {
  const t = raw.replace(/(조|억|월|년) (?=\d)/g, '$1\u0001'); // "4조 4,313억" · "1월 4일" 이 줄바꿈으로 끊기지 않게
  const ph = (t.match(/[^,.?!…]+(?:[,.](?=\d)[^,.?!…]*)*[,.?!…]*/g) || [t]).map((x) => x.trim()).filter(Boolean), g: string[] = [];
  for (const p of ph) { const l = g[g.length - 1]; if (l && (l + ' ' + p).length <= 30) g[g.length - 1] = `${l} ${p}`; else g.push(...wrapWords(p, 34)); }
  return g.map((x) => { const c = x.replace(/[,.]+$/, ''); const l = wrapWords(c, Math.max(12, Math.ceil(c.length / 2) + 3)); return c.length > 20 && l.length === 2 ? l.join(' / ') : c; }).join('\n').replace(/\u0001/g, ' ');
}
/** 대본을 그대로 장면에 넣기: 한 줄 = 장면 하나. 자료는 지금 있는 사진 · 영상을 차례로 씀 */
export function applyScript(p: AdSpec, text: string): AdSpec {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 20), out = clone(p);
  const pool = p.scenes.map((s) => s.media).filter((m) => m?.url);
  out.scenes = lines.map((l, i) => ({ id: newSceneId() + i, type: 'media' as const, media: pool.length ? clone(pool[i % pool.length]) : null, narration: l.slice(0, 300), audio: null, dur: 0, low: '', caps: autoCaps(l), c1: '#f6f9fd', c2: '#dbe7f5', head: '', rows: [], stamp: '', src: '', body: '' }));
  return cleanSpec(out);
}
