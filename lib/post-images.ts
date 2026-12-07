/**
 * 정보글(연재글) 문단 이미지 — 소제목(##) 문단마다 AI 이미지를 만들어 본문 중간중간에 넣음
 *
 *  설정  post_images        넣을 개수 0~8 (기본 3 · 0 이면 예전처럼 렌더 정지 화면을 IMAGE_1~4 자리에)
 *        post_images_mode   'ai'(문단 이미지 생성) · 'stills'(렌더 정지 화면)
 *  저장  contents.post.inline_images = [{ section, url, path, alt, prompt, provider, model, at }]
 *  발행  postBody() 가 본문 마크다운의 IMAGE 자리를 지우고, 고른 소제목 첫 문단 뒤에 ![alt](url) 를 넣어 보냄
 *        (홈페이지 관리자 쪽 변경 없음 — 마크다운 이미지가 그대로 <img> 로 그려짐)
 */
import { sbAdmin } from './supabase/server';
import { ask } from './llm';
import { logUsage } from './usage';
import { BASE_STYLE, generateImage, modelFor, providerOrder, upload } from './image-gen';
import type { Settings } from './types';

export type InlineImage = { section: string; url: string; path?: string; alt: string; prompt: string; provider?: string; model?: string; at: string; reused?: boolean };

const SKIP = /자주\s*묻는|FAQ|Q\s*&\s*A|문의|신청\s*방법\s*안내$|마무리|맺음말|참고\s*자료|출처/i;

export const postImageCount = (s: Partial<Settings>) => Math.max(0, Math.min(8, Number((s as any).post_images ?? 3)));
/** 이 글의 개수 — 작업대에서 정한 값(post.inline_count) → 설정값 */
export const countFor = (c: any, s: Partial<Settings>) => (c?.post?.inline_count != null ? Math.max(0, Math.min(8, Number(c.post.inline_count))) : postImageCount(s));
export const postImageMode = (s: Partial<Settings>) => (((s as any).post_images_mode || 'ai') === 'stills' ? 'stills' : 'ai');

/** 본문 → 소제목 목록 (## / ###) + 첫 문단 */
export function sectionsOf(md: string) {
  const lines = String(md || '').split('\n');
  const out: { heading: string; line: number; para: string }[] = [];
  lines.forEach((ln, i) => {
    const m = ln.match(/^#{2,3}\s+(.+?)\s*$/);
    if (!m) return;
    const heading = m[1].replace(/[*_`]/g, '').trim();
    let para = '';
    for (let j = i + 1; j < lines.length && !/^#{1,3}\s/.test(lines[j]); j++) {
      const t = lines[j].trim();
      if (t && !/^!\[/.test(t)) { para += (para ? ' ' : '') + t.replace(/^[-*>\d.]+\s*/, ''); if (para.length > 320) break; }
    }
    out.push({ heading, line: i, para: para.slice(0, 360) });
  });
  return out;
}

/** 넣을 소제목 고르기 — FAQ·마무리 빼고 고르게 퍼뜨림 */
export function pickSections(md: string, n: number) {
  const all = sectionsOf(md).filter((x) => !SKIP.test(x.heading));
  if (n <= 0 || !all.length) return [];
  if (all.length <= n) return all;
  const step = all.length / n;
  return Array.from({ length: n }, (_, i) => all[Math.min(all.length - 1, Math.floor(i * step + step / 2))]);
}

/** 마크다운에 문단 이미지 끼우기 (IMAGE_n 자리는 지움) */
export function withInlineImages(md: string, imgs: InlineImage[]) {
  let src = String(md || '').replace(/^\s*!\[[^\]]*\]\(IMAGE_\d+\)\s*$/gm, '').replace(/!\[[^\]]*\]\(IMAGE_\d+\)/g, '');
  if (!imgs.length) return src;
  const lines = src.split('\n');
  const used = new Set<number>();
  const inserts: { at: number; text: string }[] = [];
  const secs = sectionsOf(src);
  for (const im of imgs) {
    const s = secs.find((x) => x.heading === im.section && !used.has(x.line)) || secs.find((x) => !used.has(x.line) && !SKIP.test(x.heading));
    if (!s) continue;
    used.add(s.line);
    // 소제목 다음 첫 문단이 끝나는 줄 뒤
    let at = s.line + 1;
    while (at < lines.length && !lines[at].trim()) at++;
    while (at < lines.length && lines[at].trim() && !/^#{1,3}\s/.test(lines[at])) at++;
    inserts.push({ at, text: `\n![${im.alt.replace(/[\[\]]/g, '')}](${im.url})\n` });
  }
  inserts.sort((a, b) => b.at - a.at).forEach((x) => lines.splice(x.at, 0, x.text));
  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
}

/** 문단별 그림 묘사 (AI 한 번에) — 실패하면 소제목으로 조립 */
async function promptsFor(c: any, secs: { heading: string; para: string }[]) {
  const fallback = secs.map((x) => ({ prompt: `Editorial photo that illustrates this part of a Korean policy-finance article: "${x.heading}". Context: ${x.para.slice(0, 160)}`, alt: `${x.heading} — ${c.post?.title || c.topic || ''}`.slice(0, 90) }));
  try {
    const r = await ask<{ images: { prompt: string; alt: string }[] }>({
      task: 'post', maxTokens: 1500,
      system: 'You plan inline images for a Korean SEO article about small/medium business policy funds. Each image must visually support ONE section. Photorealistic editorial photography, Korean setting, no text/logos/real people faces.',
      prompt: `Article title: ${c.post?.title || ''}\n\n${secs.map((x, i) => `[${i + 1}] ${x.heading}\n${x.para}`).join('\n\n')}\n\nFor each section, write:\n- prompt: one concrete English shot description (place, subject, action, mood, light), 1–2 sentences, different from the others\n- alt: Korean alt text (≤60 chars) containing the section keyword\nJSON: { "images": [ { "prompt": "", "alt": "" } ] } (same order, ${secs.length} items)`,
      meta: { contentId: c.id, step: 'post', task: 'post_images' },
    });
    const list = Array.isArray(r.data?.images) ? r.data.images : [];
    return secs.map((_, i) => ({ prompt: String(list[i]?.prompt || fallback[i].prompt), alt: String(list[i]?.alt || fallback[i].alt).slice(0, 90) }));
  } catch { return fallback; }
}

/**
 * 문단 이미지 채우기 — 이미 있는 그림(같은 소제목)은 다시 쓰고 모자란 것만 생성
 *  force: 전부 다시 · only: 이 소제목만 다시 · count: 이번에만 개수 지정
 */
export async function ensurePostImages(contentId: string, s: Partial<Settings>, o: { force?: boolean; only?: string; count?: number; by?: string } = {}) {
  const db = sbAdmin();
  const { data: c } = await db.from('contents').select('id, topic, post').eq('id', contentId).single();
  if (!c?.post?.body_markdown) throw new Error('정보글 산출물이 없습니다');
  const n = o.count != null ? Math.max(0, Math.min(8, o.count)) : countFor(c, s);
  const want = pickSections(c.post.body_markdown, n);
  const have: InlineImage[] = Array.isArray(c.post.inline_images) ? c.post.inline_images : [];
  const keep = (sec: string) => !o.force && o.only !== sec ? have.find((x) => x.section === sec) : undefined;
  const missing = want.filter((x) => !keep(x.heading));
  const order = providerOrder(s);
  if (missing.length && !order.length) throw new Error('AI 이미지 키가 없습니다 — [연결·키]에 GEMINI_API_KEY(Nano Banana) 또는 OPENAI_API_KEY');
  const plans = missing.length ? await promptsFor(c, missing) : [];
  const extra = String(s.image_style || '').trim();
  const made: Record<string, InlineImage> = {};
  const errs: string[] = [];
  const rows: any[] = [];
  // 동시에 3장씩
  for (let i = 0; i < missing.length; i += 3) {
    await Promise.all(missing.slice(i, i + 3).map(async (sec, k) => {
      const pl = plans[i + k];
      const prompt = `${pl.prompt}\n\nLandscape 3:2 composition for a blog article.\n${BASE_STYLE}${extra ? `\n\nAdditional style: ${extra}` : ''}`;
      for (const p of order) {
        const t0 = Date.now();
        try {
          const g = await generateImage({ prompt, provider: p, model: modelFor(s, p), quality: s.image_quality });
          const up = await upload(contentId, g);
          made[sec.heading] = { section: sec.heading, ...up, alt: pl.alt, prompt: pl.prompt, provider: p, model: g.model, at: new Date().toISOString() };
          rows.push({ kind: 'image', platform: p === 'openai' ? 'openai' : 'gemini', model: g.model, units: 1, unit: '장', ms: Date.now() - t0 });
          return;
        } catch (e: any) { errs.push(`${sec.heading}: ${e.message}`); }
      }
    }));
  }
  if (rows.length) await logUsage(rows, { contentId, step: 'post', task: 'post_images', by: o.by }).catch(() => {});
  const list: InlineImage[] = want.map((x) => made[x.heading] || keep(x.heading)).filter(Boolean) as InlineImage[];
  // 다시 읽고 합침 (그 사이 정보글이 바뀌었을 수 있음)
  const { data: fresh } = await db.from('contents').select('post').eq('id', contentId).single();
  await db.from('contents').update({ post: { ...(fresh?.post || c.post), inline_images: list, ...(o.count != null ? { inline_count: n } : {}) } }).eq('id', contentId);
  // 안 쓰게 된 그림 정리
  const drop = have.filter((h) => h.path && !list.some((x) => x.path === h.path)).map((h) => h.path!);
  if (drop.length) db.storage.from('media').remove(drop).then(() => {}, () => {});
  return { images: list, want: want.length, made: Object.keys(made).length, errors: errs };
}

/** 발행 직전: 설정이 AI 모드면 문단 이미지를 확인(없으면 생성) → 본문 · 이미지 목록 */
export async function postImagesFor(c: any, s: Partial<Settings>, o: { generate?: boolean } = {}): Promise<{ markdown: string; images: { url: string; alt?: string }[]; note?: string; inline: InlineImage[] }> {
  const md = c.post?.body_markdown || '';
  if (postImageMode(s) === 'stills' || countFor(c, s) === 0) return { markdown: md, images: c.images || [], inline: [] };
  let imgs: InlineImage[] = Array.isArray(c.post?.inline_images) ? c.post.inline_images : [];
  let note: string | undefined;
  const need = pickSections(md, countFor(c, s)).filter((x) => !imgs.some((i) => i.section === x.heading)).length;
  if (need && o.generate !== false) {
    try { imgs = (await ensurePostImages(c.id, s)).images; } catch (e: any) { note = `문단 이미지: ${e.message}`; }
  }
  // 하나도 못 만들었으면 예전처럼 렌더 정지 화면을 IMAGE 자리에
  if (!imgs.length) return { markdown: md, images: c.images || [], note, inline: [] };
  return { markdown: withInlineImages(md, imgs), images: [], note, inline: imgs };
}
