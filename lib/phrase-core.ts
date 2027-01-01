/** 문구 보관함 — 형식 · 최종 문구 뽑기 · 순위 · 프롬프트 · 읽는 문서 (서버 접속 없음, v66) */
import { beatOf } from './motion-guide';
import { KIND_LABEL } from './content-kinds';

export type Slot = 'narration' | 'caption' | 'headline' | 'sub' | 'items' | 'title' | 'short' | 'points' | 'cta' | 'flow';
export type PhraseDraft = { slot: Slot; ord: number; beat: string | null; role: string | null; text: string; before_text: string | null };
export type Phrase = PhraseDraft & {
  id: number; source: 'content' | 'ad'; ref_id: string; slug: string | null; kind: string; topic: string | null;
  score: number | null; leads: number | null; pinned: boolean; hidden: boolean; used_count: number; final_at: string;
};
export const SLOT_LABEL: Record<Slot, string> = { narration: '대사', caption: '자막', headline: '화면 제목', sub: '화면 설명', items: '화면 목록', title: '영상 제목', short: '댓글 · 캡션 첫 줄', points: '요약 3줄', cta: '행동 유도', flow: '장면 순서' };
export const kindLabel = (k: string) => (k === 'ad' ? '광고' : KIND_LABEL[k] || k);

// worker/video/props.ts 와 같은 규칙 (그 파일은 Remotion 을 불러와 서버 라우트에서 쓸 수 없음)
const narrationOf = (sc: any, g: any) => (typeof g?.narration === 'string' && g.narration.trim() ? g.narration : sc.narration);
const captionsOf = (sc: any, g: any) => (Array.isArray(g?.captions) && g.captions.length ? g.captions : sc.captions || []);
const str = (v: any) => (typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').trim() : '');
const list = (v: any) => (Array.isArray(v) ? v.map((x) => str(typeof x === 'string' ? x : x?.text)).filter(Boolean) : []);
const flat = (s: string) => s.replace(/[^가-힣A-Za-z0-9]/g, '');

/** 영상에 실제로 들어간 문구 (대본 + 디자인 + 편집기에서 바꾼 것). ai = 단계별 AI 원본 → 사람이 고친 문장은 고치기 전도 함께 */
export function phrasesOfContent(c: any, ai: { script?: any; design?: any; copy?: any } = {}): PhraseDraft[] {
  const out: PhraseDraft[] = [];
  const put = (slot: Slot, ord: number, text: string, o: { beat?: string; role?: string; was?: string } = {}) => {
    if (!text) return;
    const was = str(o.was);
    out.push({ slot, ord, beat: o.beat || null, role: o.role || null, text: text.slice(0, 1000), before_text: was && flat(was) !== flat(text) ? was.slice(0, 1000) : null });
  };
  const by = (o: any) => new Map<string, any>((o?.scenes || []).map((x: any) => [String(x.id), x]));
  const g = by(c.design), aS = by(ai.script), aD = by(ai.design);
  const scenes = (c.script?.scenes || []).filter((x: any) => !g.get(String(x.id))?.removed);
  const beats: string[] = [];
  scenes.forEach((sc: any, i: number) => {
    const d = g.get(String(sc.id)) || {}, a = aS.get(String(sc.id)), on = sc.on_screen || {};
    const at = { beat: sc.beat, role: sc.role };
    beats.push(beatOf(sc.beat)?.label || sc.beat || sc.role || '');
    put('narration', i, str(narrationOf(sc, d)), { ...at, was: a?.narration });
    put('caption', i, list(captionsOf(sc, d)).join(' / '), { ...at, was: list(a?.captions).join(' / ') });
    put('headline', i, str(d.headline ?? on.headline), { ...at, was: aD.get(String(sc.id))?.headline ?? a?.on_screen?.headline });
    put('sub', i, str(d.sub ?? on.sub), at);
    put('items', i, list(d.items ?? on.items).join('\n'), at);
  });
  if (beats.filter(Boolean).length > 2) put('flow', 0, beats.filter(Boolean).join(' → '));
  const y = c.copy?.youtube || {}, ig = c.copy?.instagram || {}, ay = ai.copy?.youtube || {};
  put('title', 0, str(y.title), { was: ay.title });
  put('short', 0, str(y.short), { was: ay.short });
  put('short', 1, str(ig.short), { was: ai.copy?.instagram?.short });
  put('points', 0, list(y.points).join('\n'));
  put('cta', 0, str(y.cta), { was: ay.cta });
  put('cta', 1, str(ig.cta));
  return out;
}

export function phrasesOfAd(ad: any): PhraseDraft[] {
  const out: PhraseDraft[] = [], s = ad.spec || {};
  const put = (slot: Slot, ord: number, v: any, role: string | null = null) => { const text = str(v); if (text) out.push({ slot, ord, beat: null, role, text: text.slice(0, 1000), before_text: null }); };
  put('title', 0, (s.title || []).map((t: any) => str(t?.t)).filter(Boolean).join(' '));
  (s.scenes || []).forEach((x: any, i: number) => { put('narration', i, x.narration, x.type); put('caption', i, x.low || x.caps, x.type); put('headline', i, x.head, x.type); });
  put('short', 0, ad.ad_copy?.headline1); put('short', 1, ad.ad_copy?.message);
  return out;
}

/** 지난 영상의 숫자 · 금액이 새 영상에 섞이지 않게 가림 */
export const mask = (t: string) => t.replace(/\d[\d,.]*/g, (m) => (/[.,]$/.test(m) ? `○${m.slice(-1)}` : '○')).replace(/[일이삼사오육칠팔구십백천]+\s?((?:천만|만|억|조)\s?원|억|퍼센트)/g, '○$1');

/** 높을수록 먼저: 직접 고정 > 성과 점수 · DB > 사람이 고친 문장 > 최근 */
export const rankOf = (p: Phrase, now = Date.now()) =>
  (p.pinned ? 10 : 0) + (p.score == null ? 0 : (p.score - 3) * 2) + Math.min(3, p.leads || 0) + (p.before_text ? 1 : 0) + Math.max(0, 1 - (now - Date.parse(p.final_at)) / (90 * 864e5));
const usable = (p: Phrase) => !p.hidden && (p.pinned || p.score == null || p.score > 2);

/** 좋은 순으로 고르되 같은 문장 · 같은 영상이 몰리지 않게 */
export function pick(all: Phrase[], n: number, o: { slot?: Slot | Slot[]; beat?: string | null; role?: string | null; kind?: string; not?: string; ord?: number; perRef?: number }): Phrase[] {
  const slots = o.slot ? ([] as Slot[]).concat(o.slot) : null, seen = new Set<string>(), refs = new Map<string, number>(), out: Phrase[] = [];
  const ok = all.filter((p) => usable(p) && p.ref_id !== o.not && (!slots || slots.includes(p.slot)) && (!o.kind || p.kind === o.kind) && (!o.beat || p.beat === o.beat) && (!o.role || p.role === o.role) && (o.ord == null || p.ord === o.ord));
  for (const p of ok.map((x) => ({ x, r: rankOf(x) })).sort((a, b) => b.r - a.r).map((x) => x.x)) {
    const k = flat(mask(p.text)); if (seen.has(k) || (refs.get(p.ref_id) || 0) >= (o.perRef ?? 2)) continue;
    seen.add(k); refs.set(p.ref_id, (refs.get(p.ref_id) || 0) + 1); out.push(p);
    if (out.length >= n) break;
  }
  return out;
}

const why = (p: Phrase) => [p.pinned && '운영자 고정', p.score != null && `점수 ${p.score}`, p.leads && `DB ${p.leads}건`, p.before_text && '사람이 고침'].filter(Boolean).join(' · ');
const line = (p: Phrase, head = '') => `- ${head}${mask(p.text).replace(/\n/g, ' / ')}${why(p) ? `  (${why(p)})` : ''}`;
const GUARD = `영상에 실제로 쓴 우리 채널의 최종 문구입니다. 말투 · 문장 길이 · 이어 가는 법을 이어받되, 같은 문장을 다시 쓰지 않습니다. ○ 는 가린 숫자입니다. 숫자 · 기관 · 조건 · 사례는 이번 조사에 있는 것만 씁니다.`;

/** 기획 · 대사 · 디자인 · 카피 지시문에 붙이는 블록 */
export function phraseBlock(all: Phrase[], step: string, c: { id: string; content_kind?: string | null; plan?: any; script?: any }, recentHooks: string[] = []): { text: string; ids: number[] } {
  const kind = c.content_kind || 'briefing', used: Phrase[] = [], take = (l: Phrase[]) => { used.push(...l); return l; };
  const parts: string[] = [], not = c.id;
  const sec = (t: string, l: string[]) => { if (l.length) parts.push(`### ${t}\n${l.join('\n')}`); };
  if (step === 'plan') {
    sec('첫 문장', take(pick(all, 6, { slot: 'narration', ord: 0, kind, not })).map((p) => line(p)));
    sec('화면 제목', take(pick(all, 6, { slot: 'headline', kind, not })).map((p) => line(p)));
    sec('잘 된 영상의 장면 순서 (주제에 맞을 때만)', take(pick(all.filter((p) => p.pinned || (p.score ?? 0) >= 4), 2, { slot: 'flow', kind, not })).map((p) => line(p)));
  } else if (step === 'script') {
    const beats = [...new Set<string>((c.plan?.structure || []).map((x: any) => x.beat).filter(Boolean))];
    sec('장면별 대사', beats.flatMap((b) => take(pick(all, 2, { slot: 'narration', beat: b, kind, not })).map((p) => line(p, `[${beatOf(b)?.label || b}] `))));
    sec('자막', take(pick(all, 5, { slot: 'caption', kind, not })).map((p) => line(p)));
  } else if (step === 'design') {
    const roles = [...new Set<string>((c.script?.scenes || []).map((x: any) => x.role).filter(Boolean))];
    sec('화면 제목 (줄 나눔 · 길이 참고)', roles.flatMap((r) => take(pick(all, 1, { slot: 'headline', role: r, kind, not })).map((p) => line(p, `[${r}] `))));
  } else if (step === 'copy') {
    (['title', 'short', 'points', 'cta'] as Slot[]).forEach((s) => sec(SLOT_LABEL[s], take(pick(all, 3, { slot: s, kind, not })).map((p) => line(p))));
  } else if (step === 'ad') {
    sec('광고 첫 문장', take(pick(all, 5, { slot: 'narration', ord: 0, kind: 'ad', not })).map((p) => line(p)));
    sec('광고 대사', take(pick(all, 6, { slot: 'narration', kind: 'ad', not })).map((p) => line(p)));
    sec('광고 제목', take(pick(all, 4, { slot: 'title', kind: 'ad', not })).map((p) => line(p)));
  } else return { text: '', ids: [] };
  // 사람이 고친 방향은 종류가 달라도 배움
  const slots: Slot[] = step === 'copy' ? ['title', 'short', 'cta'] : step === 'design' ? ['headline'] : ['narration', 'headline', 'caption'];
  const edits = step === 'ad' ? [] : take(pick(all.filter((p) => p.before_text && p.ref_id !== not), step === 'plan' ? 4 : 6, { slot: slots }));
  sec('사람이 고친 방향 (고치기 전 → 최종)', edits.map((p) => `- ${mask(p.before_text!).replace(/\n/g, ' / ')} → ${mask(p.text).replace(/\n/g, ' / ')}`));
  if (['plan', 'script'].includes(step)) sec('최근에 이미 쓴 첫 문장 (겹치지 않게 다른 방식으로 시작)', recentHooks.slice(0, 10).map((h) => `- ${mask(h)}`));
  if (!parts.length) return { text: '', ids: [] };
  return { text: `\n\n## 우리 채널 문구 보관함\n${GUARD}\n${parts.join('\n')}`, ids: [...new Set(used.map((p) => p.id))] };
}

/** 지난 영상과 그대로 겹치는 첫 문장 · 제목 (n 글자 이상 이어서 같음) */
export function repeated(text: string, past: string[], n = 14): string {
  const a = flat(text || ''); if (a.length < 8) return '';
  for (const p of past) {
    const b = flat(p); if (a === b) return p;
    for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return p;
  }
  return '';
}

/** GitHub 에 올리는 읽는 문서 — 영상 1편 */
export function itemMd(m: { topic?: string | null; kind: string; slug?: string | null; final_at: string; score?: number | null; leads?: number | null }, rows: PhraseDraft[]): string {
  const get = (s: Slot) => rows.filter((r) => r.slot === s).sort((a, b) => a.ord - b.ord);
  const ords = [...new Set(rows.filter((r) => ['narration', 'caption', 'headline', 'sub', 'items'].includes(r.slot)).map((r) => r.ord))].sort((a, b) => a - b);
  const at = (s: Slot, o: number) => rows.find((r) => r.slot === s && r.ord === o);
  const was = (r?: PhraseDraft) => (r?.before_text ? `\n  - 고치기 전: ${r.before_text.replace(/\n/g, ' / ')}` : '');
  const one = (s: Slot, o: number) => { const r = at(s, o); return r ? `- ${SLOT_LABEL[s]}: ${r.text.replace(/\n/g, ' / ')}${was(r)}` : ''; };
  return [`# ${m.topic || m.slug || '제목 없음'}`, '', `종류: ${kindLabel(m.kind)} · 확정: ${m.final_at.slice(0, 10)}${m.score != null ? ` · 점수 ${m.score}` : ''}${m.leads ? ` · DB ${m.leads}건` : ''}`, '',
    ...get('flow').map((r) => `장면 순서: ${r.text}\n`),
    ...ords.flatMap((o) => { const n = at('narration', o) || at('headline', o); return [`## ${o + 1}. ${beatOf(n?.beat)?.label || n?.role || '장면'}`, ...(['narration', 'caption', 'headline', 'sub', 'items'] as Slot[]).map((s) => one(s, o)).filter(Boolean), '']; }),
    ...(['title', 'short', 'points', 'cta'].some((s) => get(s as Slot).length) ? ['## 게시 문구', ...(['title', 'short', 'points', 'cta'] as Slot[]).flatMap((s) => get(s).map((r) => `- ${SLOT_LABEL[s]}: ${r.text.replace(/\n/g, ' / ')}${was(r)}`)), ''] : []),
  ].join('\n');
}

/** GitHub 에 올리는 읽는 문서 — 종류별 모음 */
export function bookMd(kind: string, all: Phrase[]): string {
  const own = all.filter((p) => p.kind === kind), L: string[] = [`# ${kindLabel(kind)} — 최종 문구 모음`, '', `영상 ${new Set(own.map((p) => p.ref_id)).size}편에 실제로 쓴 문구를 좋은 순서로 모았습니다(고정 · 성과 점수 · DB · 사람이 고친 문장 우선). 숫자와 조건은 당시 기준이라 그대로 다시 쓰지 않습니다.`, ''];
  const sec = (t: string, l: Phrase[]) => { if (l.length) L.push(`## ${t}`, ...l.map((p) => `- ${p.text.replace(/\n/g, ' / ')}${why(p) ? ` _(${why(p)})_` : ''}`), ''); };
  sec('첫 문장', pick(own, 20, { slot: 'narration', ord: 0 }));
  for (const b of [...new Set(own.filter((p) => p.slot === 'narration' && p.beat).map((p) => p.beat!))]) sec(`대사 · ${beatOf(b)?.label || b}`, pick(own, 10, { slot: 'narration', beat: b }));
  if (kind === 'ad') sec('대사', pick(own, 30, { slot: 'narration', perRef: 5 }));
  for (const s of ['headline', 'caption', 'title', 'short', 'points', 'cta', 'flow'] as Slot[]) sec(SLOT_LABEL[s], pick(own, 20, { slot: s }));
  const ed = pick(own.filter((p) => p.before_text), 30, { perRef: 5 });
  if (ed.length) L.push('## 사람이 고친 문장 (고치기 전 → 최종)', ...ed.map((p) => `- ${p.before_text!.replace(/\n/g, ' / ')} → **${p.text.replace(/\n/g, ' / ')}**`), '');
  return L.join('\n');
}
