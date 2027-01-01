/**
 * 문구 보관함 (v66) — 영상으로 만들어진 최종 문구를 모아 다음 기획 · 대사 · 디자인 · 카피 · 광고에 다시 씀
 *  모으는 때: 렌더 완료 · 업로드 완료 (워커 알림) + 매일 18:00 최근 영상 다시 확인 (점수 · DB 갱신)
 *  저장: DB phrase_book (찾기 · 재사용) + GitHub data 브랜치 data/phrases/ (글자 파일 · 학습 데이터)
 */
import { sbAdmin } from './supabase/server';
import { exportNow, exportPhraseItem } from './export';
import { phraseBlock, phrasesOfAd, phrasesOfContent, repeated, type Phrase, type PhraseDraft, type Slot } from './phrase-core';

const hint = (m: string) => (/phrase_book/.test(m) ? 'DB 업데이트 필요 — supabase/migrations/027_phrase_book.sql 을 SQL Editor 에서 실행하세요' : m);
type Meta = { source: 'content' | 'ad'; ref_id: string; slug: string | null; kind: string; topic: string | null; score: number | null; leads: number | null; final_at: string };

async function save(m: Meta, drafts: PhraseDraft[], quiet = false) {
  const db = sbAdmin();
  const { data: old, error } = await db.from('phrase_book').select('*').eq('source', m.source).eq('ref_id', m.ref_id);
  if (error) throw new Error(hint(error.message));
  if (!drafts.length) return { saved: 0, changed: false };
  const prev = (old || []) as Phrase[];
  const rows = drafts.map((d) => {
    const same = prev.find((p) => p.slot === d.slot && p.text === d.text); // 장면 순서가 바뀌어도 같은 문장이면 고정 · 숨김 유지
    return { ...m, ...d, pinned: !!same?.pinned, hidden: !!same?.hidden, used_count: same?.used_count || 0, updated_at: new Date().toISOString() };
  });
  const key = (r: any) => `${r.slot}|${r.ord}`;
  const now = new Map(rows.map((r) => [key(r), r]));
  const gone = prev.filter((p) => !now.has(key(p))).map((p) => p.id);
  const changed = gone.length > 0 || rows.some((r) => { const p = prev.find((x) => key(x) === key(r)); return !p || p.text !== r.text || p.before_text !== r.before_text || p.score !== r.score || p.leads !== r.leads; });
  if (!changed) return { saved: rows.length, changed };
  const up = await db.from('phrase_book').upsert(rows, { onConflict: 'source,ref_id,slot,ord' });
  if (up.error) throw new Error(hint(up.error.message));
  if (gone.length) await db.from('phrase_book').delete().in('id', gone);
  const put = () => exportPhraseItem(m, drafts);
  if (quiet) await put().catch((e) => console.warn('문구 내보내기 대기열 실패', e?.message)); else await exportNow(put);
  return { saved: rows.length, changed };
}

/** 콘텐츠 1편의 최종 문구 저장. 영상이 없으면 아직 최종이 아니므로 저장하지 않음 */
export async function collectContent(id: string, o: { quiet?: boolean } = {}) {
  const db = sbAdmin();
  const [{ data: c }, { data: st }, { data: ex }, { data: old }] = await Promise.all([
    db.from('contents').select('*').eq('id', id).single(),
    db.from('steps').select('step, ai_output, finished_at').eq('content_id', id).in('step', ['script', 'design', 'copy', 'render']),
    db.from('exemplars').select('score, source, updated_at').eq('content_id', id).eq('step', 'script').not('score', 'is', null).order('updated_at', { ascending: false }).limit(5),
    db.from('phrase_book').select('final_at').eq('source', 'content').eq('ref_id', id).limit(1),
  ]);
  if (!c?.video_url || !c.script?.scenes?.length) return { saved: 0, changed: false };
  const ai = Object.fromEntries((st || []).map((x: any) => [x.step, x.ai_output]));
  const rendered = (st || []).find((x: any) => x.step === 'render')?.finished_at;
  const score = (ex || []).find((x: any) => x.source === 'performance')?.score ?? ex?.[0]?.score ?? null; // 실제 성과가 있으면 그것 우선
  return save({
    source: 'content', ref_id: id, slug: c.slug, kind: c.content_kind || 'briefing', topic: c.research?.topic || c.topic || null,
    score, leads: c.lead_stats?.total ?? null, final_at: rendered || old?.[0]?.final_at || c.published_at || c.created_at,
  }, phrasesOfContent(c, ai), o.quiet);
}

export async function collectAd(id: string, o: { quiet?: boolean } = {}) {
  const { data: a } = await sbAdmin().from('ad_projects').select('id, name, target, spec, ad_copy, status, video_url, rendered_at, created_at').eq('id', id).single();
  if (!a?.video_url || a.status !== 'done') return { saved: 0, changed: false };
  return save({ source: 'ad', ref_id: id, slug: `ad-${String(id).slice(0, 8)}`, kind: 'ad', topic: a.target || a.name || null, score: null, leads: null, final_at: a.rendered_at || a.created_at }, phrasesOfAd(a), o.quiet);
}

/** 이미 만든 영상 훑기. 매일은 최근 60편, [지난 영상 모으기]는 offset 을 늘려 가며 전부 */
export async function sweepPhrases(o: { limit?: number; offset?: number; budgetMs?: number } = {}) {
  const db = sbAdmin(), t0 = Date.now(), limit = o.limit || 60, from = o.offset || 0;
  const [cs, as] = await Promise.all([
    db.from('contents').select('id').not('video_url', 'is', null).order('created_at', { ascending: false }).order('id').range(from, from + limit - 1),
    db.from('ad_projects').select('id').eq('status', 'done').not('video_url', 'is', null).order('created_at', { ascending: false }).order('id').range(from, from + limit - 1),
  ]);
  if (cs.error) throw new Error(cs.error.message);
  const jobs = [...(cs.data || []).map((x: any) => () => collectContent(x.id, { quiet: true })), ...(as.data || []).map((x: any) => () => collectAd(x.id, { quiet: true }))];
  const r = { videos: 0, phrases: 0, changed: 0, errors: [] as string[], next: null as number | null };
  let i = 0;
  for (; i < jobs.length && Date.now() - t0 < (o.budgetMs || 120_000); i += 5) {
    for (const x of await Promise.allSettled(jobs.slice(i, i + 5).map((f) => f()))) {
      if (x.status === 'rejected') r.errors.push(String(x.reason?.message || x.reason));
      else if (x.value.saved) { r.videos++; r.phrases += x.value.saved; if (x.value.changed) r.changed++; }
    }
  }
  if (r.errors.length && !r.videos) throw new Error(r.errors[0]);
  if (i < jobs.length) r.next = from; // 시간이 모자라면 같은 구간 다시 (이미 저장한 것은 바로 지나감)
  else if ((cs.data || []).length === limit || (as.data || []).length === limit) r.next = from + limit;
  return r;
}

const COLS = 'id, source, ref_id, slug, kind, topic, slot, ord, beat, role, text, before_text, score, leads, pinned, hidden, used_count, final_at';
/** 생성에 쓸 후보: 같은 종류 최근 것 + 고정 · 고득점(오래돼도) + 사람이 고친 것(종류 무관) */
async function pool(kind: string): Promise<Phrase[]> {
  const q = () => sbAdmin().from('phrase_book').select(COLS).eq('hidden', false).order('final_at', { ascending: false });
  const rs = await Promise.all([q().eq('kind', kind).limit(900), q().eq('kind', kind).or('pinned.eq.true,score.gte.4').limit(400), q().not('before_text', 'is', null).limit(150)]);
  const m = new Map<number, Phrase>();
  for (const r of rs) { if (r.error) throw new Error(r.error.message); for (const p of (r.data || []) as any[]) m.set(p.id, p); }
  return [...m.values()];
}
async function recent(slot: Slot, not: string, days = 90) {
  const { data } = await sbAdmin().from('phrase_book').select('text').eq('slot', slot).eq('ord', 0).eq('source', 'content').neq('ref_id', not).gte('final_at', new Date(Date.now() - days * 864e5).toISOString()).order('final_at', { ascending: false }).limit(120);
  return (data || []).map((x: any) => x.text as string);
}

export async function phrasesFor(step: string, c: any) {
  const ad = step === 'ad';
  const [all, hooks] = await Promise.all([pool(ad ? 'ad' : c.content_kind || 'briefing'), ['plan', 'script'].includes(step) ? recent('narration', c.id, 45) : Promise.resolve([] as string[])]);
  return phraseBlock(all, step, c, hooks);
}

/** 지난 영상과 첫 문장 · 제목이 그대로 겹치면 알려 줌 (막지는 않음) */
export async function repeatChecks(step: string, out: any, c: any): Promise<{ level: 'warn'; msg: string }[]> {
  const t = step === 'plan' ? out?.chosen_hook : step === 'script' ? out?.scenes?.[0]?.narration : step === 'copy' ? out?.youtube?.title : '';
  if (!t) return [];
  const hit = repeated(t, await recent(step === 'copy' ? 'title' : 'narration', c.id));
  return hit ? [{ level: 'warn', msg: `${step === 'copy' ? '제목' : '첫 문장'}이 지난 영상과 겹침: "${hit.slice(0, 50)}" — 다르게 시작하세요` }] : [];
}

export async function markPhrasesUsed(ids: number[]) {
  if (!ids.length) return;
  const db = sbAdmin();
  const { data } = await db.from('phrase_book').select('id, used_count').in('id', ids);
  await Promise.all((data || []).map((x: any) => db.from('phrase_book').update({ used_count: (x.used_count || 0) + 1 }).eq('id', x.id)));
}

export async function listPhrases(o: { kind?: string; slot?: string; beat?: string; q?: string; sort?: string; only?: string; page?: number; size?: number }) {
  const size = Math.min(100, Math.max(1, o.size || 50)), from = Math.max(0, o.page || 0) * size;
  let q = sbAdmin().from('phrase_book').select(COLS, { count: 'exact' });
  if (o.kind) q = q.eq('kind', o.kind);
  if (o.slot === 'hook') q = q.eq('slot', 'narration').eq('ord', 0); else if (o.slot) q = q.eq('slot', o.slot);
  if (o.beat) q = q.eq('beat', o.beat);
  if (o.only === 'pinned') q = q.eq('pinned', true);
  if (o.only === 'edited') q = q.not('before_text', 'is', null);
  q = q.eq('hidden', o.only === 'hidden');
  const word = String(o.q || '').replace(/[%_,()"\\*]/g, ' ').trim();
  if (word) q = q.or(`text.ilike.%${word}%,topic.ilike.%${word}%`);
  q = q.order('pinned', { ascending: false });
  if (o.sort !== 'new') q = q.order('score', { ascending: false, nullsFirst: false }).order('leads', { ascending: false, nullsFirst: false });
  const { data, count, error } = await q.order('final_at', { ascending: false }).order('ref_id').order('ord').range(from, from + size - 1);
  if (error) throw new Error(hint(error.message));
  return { items: (data || []) as any as Phrase[], total: count || 0, size };
}

export async function setPhrase(id: number, p: { pinned?: boolean; hidden?: boolean }) {
  const patch: any = {};
  if (p.pinned != null) { patch.pinned = !!p.pinned; if (p.pinned) patch.hidden = false; }
  if (p.hidden != null) { patch.hidden = !!p.hidden; if (p.hidden) patch.pinned = false; }
  const { error } = await sbAdmin().from('phrase_book').update(patch).eq('id', id);
  if (error) throw new Error(hint(error.message));
}
