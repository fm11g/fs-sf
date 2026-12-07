/**
 * 정보글 대표 이미지 AI 생성 (서버)
 *   OpenAI GPT Image  : POST /v1/images/generations  → data[0].b64_json   (OPENAI_API_KEY)
 *   Gemini Nano Banana: POST /v1beta/models/{m}:generateContent → parts[].inlineData (GEMINI_API_KEY)
 *
 *  - 만든 그림은 Supabase media 버킷 post-images/ 에 저장 → 공개 https 주소를 홈페이지 관리자에 보냄
 *    (관리자가 받아서 제목·분류를 얹은 1200×630 대표 카드로 합성)
 *  - 콘텐츠당 한 번만 생성해 contents.post.ai_image 에 기억 → 미리보기·발행·재발행 모두 같은 그림 (비용 1회)
 *    [다시 만들기]를 누를 때만 새로 생성
 *  - 실패 순서: 고른 제공자 → 다른 제공자 → Pexels·Unsplash(키가 있을 때) → null(브랜드 카드)
 */
import { createHash } from 'crypto';
import { sbAdmin } from './supabase/server';
import { defaultQuery, findPhoto, type Photo } from './photo';
import type { Settings } from './types';

import { DEFAULT_MODEL, PROVIDER_KO, type ImageMode, type ImageProvider } from './image-models';
export { IMAGE_MODELS, DEFAULT_MODEL, PROVIDER_KO, type ImageMode, type ImageProvider } from './image-models';

/** 모든 대표 이미지에 붙는 공통 지시 — 글자·로고·실존 인물 없이, 가운데 아래는 제목이 얹힐 자리 */
export const BASE_STYLE =
  'Editorial photograph for a Korean government policy-finance news article. Realistic, natural light, shallow depth of field, ' +
  'clean modern Korean small-business setting, calm and trustworthy mood, muted navy and teal accents. Wide 16:9 landscape composition, ' +
  'main subject on the right or upper area, leave the lower-left third uncluttered for a headline overlay. ' +
  'Absolutely no text, letters, numbers, signs, logos, watermarks, flags or banknotes. No recognizable real people; if people appear, show hands or backs only.';

const keyOf = (p: ImageProvider) => String((p === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY) || '');
export const hasKey = (p: ImageProvider) => keyOf(p).length > 10;

/** 설정 → 실제로 시도할 제공자 순서 */
export function providerOrder(s: Partial<Settings>): ImageProvider[] {
  const mode = (s.image_provider || 'auto') as ImageMode;
  if (mode === 'none' || mode === 'stock') return [];
  const pref: ImageProvider[] = mode === 'openai' ? ['openai', 'gemini'] : ['gemini', 'openai'];
  const order = mode === 'auto' ? pref : s.image_fallback === false ? [mode] : pref;
  return order.filter(hasKey);
}
export const modelFor = (s: Partial<Settings>, p: ImageProvider) => String((p === 'openai' ? s.image_model_openai : s.image_model_gemini) || DEFAULT_MODEL[p]).trim();

/** 정보글 → 이미지 프롬프트 (정보글 단계 image_prompt 우선, 없으면 검색어·분류로 조립) */
export function promptFor(c: any, s: Partial<Settings>, override?: string) {
  const p = c.post || {};
  const scene = String(override || p.image_prompt || '').trim()
    || `Scene: ${[p.thumb_query, p.thumb_query_alt].filter(Boolean).join(', ') || defaultQuery(`${p.category || ''} ${p.title || ''} ${c.topic || ''}`)}.`;
  const extra = String(s.image_style || '').trim();
  return `${scene}\n\n${BASE_STYLE}${extra ? `\n\nAdditional style: ${extra}` : ''}`;
}

export type Gen = { buf: Buffer; mime: string; provider: ImageProvider; model: string };

async function readErr(r: Response) {
  const t = await r.text().catch(() => '');
  try { const j = JSON.parse(t); return j.error?.message || j.message || t.slice(0, 300); } catch { return t.slice(0, 300); }
}

async function openai(prompt: string, model: string, quality: string): Promise<Gen> {
  const body: any = { model, prompt, size: '1536x1024', n: 1, quality: quality || 'medium' };
  let r: Response | null = null;
  for (let i = 0; i < 2; i++) {
    r = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', signal: AbortSignal.timeout(170000),
      headers: { authorization: `Bearer ${keyOf('openai')}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (r.ok || r.status !== 400 || i) break;
    // 모델마다 받는 크기·품질 값이 달라서 거부되면 기본값으로 한 번 더
    delete body.size; delete body.quality;
  }
  if (!r!.ok) {
    const m = await readErr(r!);
    throw new Error(`OpenAI ${r!.status}: ${/verif/i.test(m) ? '조직 인증(Organization Verification)이 필요합니다 — platform.openai.com > Settings > Organization' : m}`);
  }
  const j: any = await r!.json();
  const d = j.data?.[0];
  if (d?.b64_json) return { buf: Buffer.from(d.b64_json, 'base64'), mime: `image/${j.output_format || 'png'}`, provider: 'openai', model };
  if (d?.url) {
    const g = await fetch(d.url, { signal: AbortSignal.timeout(30000) });
    return { buf: Buffer.from(await g.arrayBuffer()), mime: (g.headers.get('content-type') || 'image/png').split(';')[0], provider: 'openai', model };
  }
  throw new Error('OpenAI: 이미지가 비어 있습니다');
}

async function gemini(prompt: string, model: string): Promise<Gen> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body: any = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9' } },
  };
  let r: Response | null = null;
  for (let i = 0; i < 2; i++) {
    r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(170000), headers: { 'x-goog-api-key': keyOf('gemini'), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok || r.status !== 400 || i) break;
    delete body.generationConfig.imageConfig; // 비율 옵션을 안 받는 모델이면 빼고 다시
  }
  if (!r!.ok) throw new Error(`Gemini ${r!.status}: ${await readErr(r!)}`);
  const j: any = await r!.json();
  const parts: any[] = j.candidates?.[0]?.content?.parts || [];
  const img = parts.find((x) => x.inlineData?.data || x.inline_data?.data);
  const d = img?.inlineData || img?.inline_data;
  if (!d?.data) {
    const why = j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || parts.find((x) => x.text)?.text?.slice(0, 120) || '응답에 이미지 없음';
    throw new Error(`Gemini: ${why}`);
  }
  return { buf: Buffer.from(d.data, 'base64'), mime: d.mimeType || d.mime_type || 'image/png', provider: 'gemini', model };
}

/** 그림 1장 생성 (저장 안 함) */
export async function generateImage(o: { prompt: string; provider: ImageProvider; model?: string; quality?: string }): Promise<Gen> {
  if (!hasKey(o.provider)) throw new Error(`${PROVIDER_KO[o.provider]} 키가 없습니다 — [연결·키]에 ${o.provider === 'openai' ? 'OPENAI_API_KEY' : 'GEMINI_API_KEY'}`);
  const model = o.model || DEFAULT_MODEL[o.provider];
  const g = o.provider === 'openai' ? await openai(o.prompt, model, o.quality || 'medium') : await gemini(o.prompt, model);
  if (g.buf.length < 2000) throw new Error('이미지가 너무 작습니다');
  if (g.buf.length > 8 * 1024 * 1024) throw new Error('이미지가 8MB 를 넘습니다 — 품질을 낮춰 주세요');
  return g;
}

/** media 버킷에 올리고 공개 주소 */
export async function upload(contentId: string, g: Gen) {
  const ext = g.mime.includes('jpeg') || g.mime.includes('jpg') ? 'jpg' : g.mime.includes('webp') ? 'webp' : 'png';
  const h = createHash('sha1').update(g.buf).digest('hex').slice(0, 10);
  const path = `post-images/${contentId}-${h}.${ext}`;
  const db = sbAdmin();
  const { error } = await db.storage.from('media').upload(path, g.buf, { contentType: g.mime, upsert: true, cacheControl: '31536000' });
  if (error) throw new Error(`이미지 저장 실패: ${error.message}`);
  return { path, url: db.storage.from('media').getPublicUrl(path).data.publicUrl };
}

export type AiImage = { url: string; path: string; provider: ImageProvider; model: string; prompt: string; at: string; tries?: string[] };

const toPhoto = (a: AiImage): Photo => ({ id: `ai:${a.path}`, url: a.url, credit: { name: 'AI 생성 이미지', source: a.provider === 'openai' ? 'GPT Image' : 'Nano Banana' } });

/**
 * 콘텐츠 대표 이미지 만들기 + 기억 (contents.post.ai_image)
 * 순서대로 시도하고 실패 사유를 모아 돌려줌
 */
export async function makeAiImage(contentId: string, s: Partial<Settings>, o: { prompt?: string; provider?: ImageProvider; model?: string } = {}): Promise<AiImage> {
  const db = sbAdmin();
  const { data: c } = await db.from('contents').select('id, topic, post').eq('id', contentId).single();
  if (!c?.post) throw new Error('정보글 산출물이 없습니다');
  const order = o.provider ? [o.provider, ...providerOrder(s).filter((p) => p !== o.provider)] : providerOrder(s);
  if (!order.length) throw new Error('AI 이미지 키가 없습니다 — [연결·키 > 오늘의 정책자금 사이트]에 GEMINI_API_KEY 또는 [AI]에 OPENAI_API_KEY');
  const prompt = promptFor(c, s, o.prompt);
  const tries: string[] = [];
  for (const p of order) {
    try {
      const model = p === o.provider && o.model ? o.model : modelFor(s, p);
      const g = await generateImage({ prompt, provider: p, model, quality: s.image_quality });
      const up = await upload(contentId, g);
      const ai: AiImage = { ...up, provider: p, model: g.model, prompt: o.prompt || c.post.image_prompt || '', at: new Date().toISOString(), tries };
      // 예전 그림 정리 (홈페이지는 이미 자기 저장소에 합성본을 갖고 있음)
      const old = c.post.ai_image?.path;
      await db.from('contents').update({ post: { ...c.post, ai_image: ai, ...(o.prompt ? { image_prompt: o.prompt } : {}) } }).eq('id', contentId);
      if (old && old !== up.path) db.storage.from('media').remove([old]).then(() => {}, () => {});
      return ai;
    } catch (e: any) {
      tries.push(`${PROVIDER_KO[p]}: ${e.message}`);
    }
  }
  throw new Error(tries.join(' / '));
}

/**
 * 발행·미리보기에서 쓰는 대표 이미지 고르기
 *   AI 모드: 기억해 둔 그림 → 없으면 생성 → 실패하면 사진 검색(키 있을 때) → null
 *   stock  : Pexels·Unsplash 만     none: 브랜드 카드
 */
export async function pickPostImage(c: any, s: Partial<Settings>, o: { generate?: boolean } = {}): Promise<{ photo: Photo | null; note?: string }> {
  const mode = (s.image_provider || 'auto') as ImageMode;
  if (mode === 'none') return { photo: null };
  const p = c.post || {};
  const stock = () => findPhoto([p.thumb_query, p.thumb_query_alt, defaultQuery(`${p.category || ''} ${p.title || ''} ${c.topic || ''}`)]).catch(() => null);
  if (mode === 'stock') return { photo: await stock() };
  if (p.ai_image?.url) return { photo: toPhoto(p.ai_image) };
  let note: string | undefined;
  if (o.generate !== false && providerOrder(s).length) {
    try { return { photo: toPhoto(await makeAiImage(c.id, s)) }; } catch (e: any) { note = e.message; }
  } else if (!providerOrder(s).length) note = 'AI 이미지 키 없음';
  const ph = await stock();
  return { photo: ph, note: note ? `${note}${ph ? ' → 무료 사진으로 대체' : ' → 브랜드 카드'}` : undefined };
}
