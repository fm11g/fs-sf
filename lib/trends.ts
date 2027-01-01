import { hydrateEnv } from './secrets';
import { sbAdmin } from './supabase/server';
import { extractJSON } from './llm';
import { logUsage } from './usage';
import { scoreVideos, keywordsOf, relevant, isoSec, type Trend, type TrendVideo, type TrendStudy, type TrendIg } from './trend-core';

/**
 * 인기 영상 분석 (v65) — 지금 조회수가 나오는 쇼츠를 찾아, 어떻게 시작하고 이어 가는지까지 뜯어봄.
 *  ① 유튜브: YouTube Data API 로 주제별 인기 쇼츠 (조회수 · 하루 평균 조회수). YT_API_KEY 가 없으면 [유튜브 계정 연결] 토큰을 그대로 씀
 *  ② 영상 속 흐름 · 말: Gemini 에 공개 영상 주소를 주고 초 단위로 분석 (GEMINI_API_KEY). 영상 1편당 1번만 분석해 저장
 *  ③ 인스타: 해시태그 인기 게시물 (페이스북 로그인 토큰 EAA… + Meta 앱 검수 필요). 없으면 조사 AI 가 웹 검색으로 대신 확인
 * 형식 · 흐름만 배움 — 문장을 그대로 가져오지 않음(lint 가 겹치는 문장을 막음), 사실은 공고 · 기관 자료만.
 */
const DAY = 864e5;
const SEEDS: Record<string, string[]> = {
  briefing: ['정책자금 신청', '소상공인 지원금', '창업 지원금'],
  tip: ['정책자금 거절', '사업자 대출 팁', '정부지원금 받는법'],
  info: ['정책자금 조건', '운전자금 시설자금 차이', '사업자 정부지원'],
  issue: ['자영업 폐업', '소상공인 위기', '금리 인하 자영업자', '올해 경기 전망'],
  review: ['정책자금 후기', '소상공인 대출 후기', '정부지원금 후기'],
};
const TAGS: Record<string, string[]> = {
  issue: ['자영업자', '폐업'], briefing: ['정책자금', '소상공인지원금'], tip: ['정책자금', '정부지원금'], info: ['정책자금', '사업자대출'], review: ['정책자금', '소상공인'],
};
export const TREND_KINDS = Object.keys(SEEDS);
const kindOf = (k?: string | null) => (k && SEEDS[k] ? k : 'briefing');
const geminiKey = () => String(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '');
const trendModel = () => String(process.env.TREND_GEMINI_MODEL || 'gemini-3.8-flash');

// ── 저장 (테이블이 없으면 저장 없이 동작) ──
async function cacheGet<T>(key: string, maxAge: number): Promise<T | null> {
  const { data } = await sbAdmin().from('trend_cache').select('data, fetched_at').eq('key', key).maybeSingle();
  return data && Date.now() - Date.parse(data.fetched_at) < maxAge ? (data.data as T) : null;
}
async function cachePut(key: string, data: unknown) {
  await sbAdmin().from('trend_cache').upsert({ key, data, fetched_at: new Date().toISOString() });
}

// ── 유튜브 ──
async function ytAuth(): Promise<{ qs: string; headers: Record<string, string>; via: 'api' | 'oauth' } | null> {
  const key = process.env.YT_API_KEY;
  if (key) return { qs: `&key=${encodeURIComponent(key)}`, headers: {}, via: 'api' };
  const { YT_CLIENT_ID: id, YT_CLIENT_SECRET: sec, YT_REFRESH_TOKEN: ref } = process.env;
  if (!id || !sec || !ref) return null;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ client_id: id, client_secret: sec, refresh_token: ref, grant_type: 'refresh_token' }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error(`유튜브 연결이 만료됐습니다 (${j.error || r.status}) — [연결·키]에서 유튜브 계정을 다시 연결하세요`);
  return { qs: '', headers: { authorization: `Bearer ${j.access_token}` }, via: 'oauth' };
}
type Auth = NonNullable<Awaited<ReturnType<typeof ytAuth>>>;
async function yt(path: string, a: Auth) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}${a.qs}`, { headers: a.headers, signal: AbortSignal.timeout(12_000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const why = j?.error?.errors?.[0]?.reason || '';
    throw new Error(/quota/i.test(why) ? '유튜브 검색 하루 한도(기본 100회)를 다 썼습니다 — 한국 시간 오후 4~5시쯤 초기화됩니다' : `유튜브 검색 실패: ${j?.error?.message || r.status}`);
  }
  return j;
}
/** 검색어 하나의 인기 쇼츠 (최근 days 일 · 한국어 · 3분 이하). 검색어별 12시간 저장 */
async function searchShorts(q: string, a: Auth, days: number): Promise<TrendVideo[]> {
  const ck = `q:${days}:${q}`;
  const hit = await cacheGet<TrendVideo[]>(ck, DAY / 2);
  if (hit) return hit;
  const after = new Date(Date.now() - days * DAY).toISOString().slice(0, 19) + 'Z';
  const s = await yt(`search?part=snippet&type=video&videoDuration=short&order=viewCount&maxResults=25&regionCode=KR&relevanceLanguage=ko&publishedAfter=${after}&q=${encodeURIComponent(q)}`, a);
  const ids = (s.items || []).map((x: any) => x.id?.videoId).filter(Boolean);
  if (!ids.length) { await cachePut(ck, []); return []; }
  const v = await yt(`videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}`, a);
  const out: TrendVideo[] = (v.items || []).map((x: any) => ({
    id: x.id, title: String(x.snippet?.title || ''), channel: String(x.snippet?.channelTitle || ''), url: `https://www.youtube.com/shorts/${x.id}`,
    thumb: x.snippet?.thumbnails?.medium?.url || '', published: x.snippet?.publishedAt, duration: isoSec(x.contentDetails?.duration),
    views: Number(x.statistics?.viewCount || 0), likes: Number(x.statistics?.likeCount || 0), comments: Number(x.statistics?.commentCount || 0),
    tags: (x.snippet?.tags || []).slice(0, 12), query: q, vpd: 0,
  })).filter((x: TrendVideo) => x.duration > 0 && x.duration <= 180 && relevant(x));
  await cachePut(ck, out);
  return out;
}
/** 유튜브 검색창 자동완성 = 사람들이 실제로 치는 말 (비공식 주소라 막히면 조용히 건너뜀) */
async function suggest(q: string): Promise<string[]> {
  try {
    const r = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=ko&gl=kr&ie=utf-8&oe=utf-8&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(5000) });
    const j: any = await r.json();
    return (Array.isArray(j?.[1]) ? j[1] : []).map(String).slice(0, 8);
  } catch { return []; }
}

// ── 영상 뜯어보기 (Gemini) ──
const STUDY_PROMPT = `이 한국어 숏폼을 끝까지 보고 들은 뒤, 왜 사람들이 멈추고 끝까지 보는지 초 단위로 분석하세요. 다른 주제에 그대로 적용할 수 있는 "방법"을 뽑는 것이 목적입니다.
- 실제로 보고 들은 것만 적습니다. 안 들리거나 안 보이면 빈 문자열.
- says 는 그 구간에서 하는 말의 요지를 당신의 말로 요약합니다 (받아쓰기 금지). phrases 만 짧은 말버릇 · 연결 표현을 12자 이내로.
JSON 하나만:
{"hook":{"line":"첫 문장이 하는 말의 요지","device":"멈추게 하는 장치 (반전 · 손해 · 숫자 · 질문 · 결과 먼저 등)","screen":"첫 2초 화면과 큰 글씨"},
"beats":[{"from":0,"to":3,"role":"훅|문제|이유|방법|예시|반전|정리|행동","says":"요지","technique":"다음을 계속 보게 만드는 방법"}],
"phrases":["짧은 연결 표현 (12자 이내)"],"tone":"말투 · 어미 · 속도","retention":["끝까지 보게 만든 장치와 시점"],"cta":"마지막 행동 유도 방식","why":"조회수가 나온 이유 한두 문장","weak":"우리가 따라 하면 안 되는 점 (과장 · 부정확 등)"}`;

async function study(v: TrendVideo, ms: number, contentId?: string): Promise<TrendStudy> {
  const hit = await cacheGet<TrendStudy>(`vid:${v.id}`, 120 * DAY);
  if (hit) return hit;
  const model = trendModel(); const t0 = Date.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'x-goog-api-key': geminiKey(), 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ file_data: { file_uri: `https://www.youtube.com/watch?v=${v.id}` } }, { text: STUDY_PROMPT }] }], generationConfig: { responseMimeType: 'application/json' } }),
  });
  const j: any = await r.json().catch(() => ({}));
  const u = j.usageMetadata || {};
  await logUsage([{ platform: 'gemini', model, input_tokens: u.promptTokenCount || 0, output_tokens: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), ms: Date.now() - t0, ok: r.ok, error: r.ok ? undefined : j?.error?.message } as any], { contentId, task: 'trend' });
  if (!r.ok) throw new Error(`Gemini ${r.status}: ${String(j?.error?.message || '').slice(0, 140)}`);
  const text = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('');
  const d: any = extractJSON(text);
  const arr = (x: any, n: number) => (Array.isArray(x) ? x : []).slice(0, n);
  const str = (x: any, n: number) => String(x ?? '').slice(0, n);
  const out: TrendStudy = {
    id: v.id, hook: { line: str(d.hook?.line, 120), device: str(d.hook?.device, 120), screen: str(d.hook?.screen, 160) },
    beats: arr(d.beats, 12).map((b: any) => ({ from: Number(b.from) || 0, to: Number(b.to) || 0, role: str(b.role, 12), says: str(b.says, 120), technique: str(b.technique, 120) })),
    phrases: arr(d.phrases, 8).map((x) => str(x, 16)), tone: str(d.tone, 160), retention: arr(d.retention, 6).map((x) => str(x, 140)), cta: str(d.cta, 120), why: str(d.why, 240), weak: str(d.weak, 160),
  };
  if (!out.beats.length) throw new Error('영상 분석 결과가 비어 있음');
  await cachePut(`vid:${v.id}`, out);
  return out;
}

// ── 인스타 해시태그 인기 게시물 ──
async function igTop(tags: string[]): Promise<{ items: TrendIg[]; note?: string }> {
  const fb = (t?: string) => (String(t || '').startsWith('EAA') ? String(t) : '');
  const token = fb(process.env.IG_ACCESS_TOKEN) || fb(process.env.META_ADS_TOKEN);
  const user = fb(process.env.IG_ACCESS_TOKEN) ? process.env.IG_USER_ID : process.env.META_IG_USER_ID;
  if (!token || !user) return { items: [], note: '인스타 인기 게시물은 지금 토큰으로 볼 수 없습니다 (페이스북 로그인 토큰 + Meta 앱 검수 필요) — 조사 AI 가 웹 검색으로 대신 확인합니다' };
  const G = `https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v25.0'}`;
  const get = async (u: string) => {
    const r = await fetch(`${G}/${u}&access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(12_000) });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error?.message || `오류 ${r.status}`);
    return j;
  };
  try {
    const all: TrendIg[] = [];
    for (const tag of tags) {
      const ck = `ig:${tag}`;
      let list = await cacheGet<TrendIg[]>(ck, DAY);
      if (!list) {
        const id = (await get(`ig_hashtag_search?user_id=${user}&q=${encodeURIComponent(tag)}`)).data?.[0]?.id;
        const m = id ? (await get(`${id}/top_media?user_id=${user}&limit=30&fields=caption,like_count,comments_count,media_type,permalink`)).data || [] : [];
        list = m.map((x: any) => ({ tag, first: String(x.caption || '').split('\n').find((l: string) => l.trim())?.trim().slice(0, 80) || '', likes: Number(x.like_count || 0), comments: Number(x.comments_count || 0), type: x.media_type, url: x.permalink }));
        await cachePut(ck, list);
      }
      all.push(...(list || []));
    }
    const seen = new Set<string>();
    return { items: all.filter((x) => x.first && !seen.has(x.url) && seen.add(x.url)).sort((a, b) => b.likes + b.comments * 3 - (a.likes + a.comments * 3)).slice(0, 8) };
  } catch (e: any) { return { items: [], note: `인스타 인기 게시물 조회 실패: ${String(e.message).slice(0, 140)}` }; }
}

/** 모으기: 검색 → 순위 → 상위 영상 분석. budgetMs 안에 끝나는 만큼만 (나머지는 안내로) */
export async function collectTrend(o: { kind?: string | null; queries?: string[]; studies?: number; budgetMs?: number; contentId?: string }): Promise<Trend> {
  await hydrateEnv();
  const t0 = Date.now(); const budget = o.budgetMs ?? 60_000; const kind = kindOf(o.kind);
  const topical = [...new Set((o.queries || []).map((x) => String(x || '').trim()).filter((x) => x.length > 1 && x.length <= 40))].slice(0, 3);
  // 조사 단계(주제 전)에는 종류별 검색어 + 사업자들이 지금 보는 경제 소식 하나, 주제가 정해지면 그 주제 위주
  const queries = topical.length ? [...topical, SEEDS[kind][0]] : [...new Set([...SEEDS[kind], ...(kind === 'issue' || kind === 'review' ? [] : [SEEDS.issue[0]])])];
  const notes: string[] = [];
  let via: Trend['via'] = 'none'; let pool: TrendVideo[] = [];
  const igP = igTop(TAGS[kind]); const sgP = Promise.all(queries.slice(0, 3).map(suggest));
  try {
    const a = await ytAuth();
    if (!a) notes.push('유튜브가 연결되지 않아 인기 영상을 못 봤습니다 — [연결·키]에서 유튜브 계정 연결 또는 YT_API_KEY 입력');
    else {
      via = a.via;
      const got = await Promise.allSettled(queries.map((q) => searchShorts(q, a, 90)));
      pool = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : []));
      const bad = got.find((g) => g.status === 'rejected') as PromiseRejectedResult | undefined;
      if (bad) notes.push(String(bad.reason?.message || bad.reason));
      else if (!pool.length) notes.push('최근 90일 안에 이 주제의 인기 쇼츠를 찾지 못했습니다');
    }
  } catch (e: any) { notes.push(e.message); }
  const videos = scoreVideos(pool, topical).slice(0, 10);
  const studies: TrendStudy[] = [];
  const want = o.studies ?? 3;
  if (videos.length && want) {
    if (!geminiKey()) notes.push('GEMINI_API_KEY 가 없어 영상 속 흐름 · 말은 분석하지 못했습니다 (제목 · 조회수만 참고)');
    else {
      const left = Math.max(5_000, budget - (Date.now() - t0));
      const res = await Promise.allSettled(videos.slice(0, want).map((v) => study(v, left, o.contentId)));
      res.forEach((x) => { if (x.status === 'fulfilled') studies.push(x.value); });
      const fail = res.filter((x) => x.status === 'rejected') as PromiseRejectedResult[];
      if (fail.length) notes.push(`영상 ${fail.length}편은 분석하지 못했습니다: ${/abort|timeout/i.test(String(fail[0].reason)) ? '시간 초과 — [다시 분석]을 누르면 이어서 합니다' : String(fail[0].reason?.message || fail[0].reason).slice(0, 140)}`);
    }
  } else if (videos.length) {
    for (const v of videos.slice(0, 5)) { const s = await cacheGet<TrendStudy>(`vid:${v.id}`, 120 * DAY); if (s) studies.push(s); }
  }
  const [ig, sg] = await Promise.all([igP, sgP]);
  if (ig.note) notes.push(ig.note);
  return { at: new Date().toISOString(), kind, queries, topical: topical.length > 0, via, videos, studies, keywords: keywordsOf(videos), suggestions: [...new Set(sg.flat())].slice(0, 15), ig: ig.items, notes };
}

/** 조사 결과 → 유튜브 검색어 (조사 AI 가 적은 시청자 검색어 우선) */
export function queriesOf(c: any): string[] {
  const r = c.research || {};
  const q = (r.trend?.search_queries || []).filter(Boolean);
  if (q.length) return q;
  return [...(r.keywords || []).slice(0, 2), !r.topic && c.topic].filter((x: any) => typeof x === 'string' && x);
}

/** 콘텐츠에 쓸 분석을 준비 (있으면 그대로 · 없거나 주제가 정해진 뒤 처음이면 새로 모아 저장) */
export async function trendFor(c: any, step: 'research' | 'plan' | 'script', o: { force?: boolean; budgetMs?: number; studies?: number } = {}): Promise<Trend | null> {
  const old: Trend | null = c.trend || null;
  const queries = step === 'research' ? (c.topic ? [c.topic] : []) : queriesOf(c);
  const fresh = old && Date.now() - Date.parse(old.at) < 3 * DAY && old.kind === kindOf(c.content_kind) && queries.slice(0, 3).every((q) => old.queries.includes(q));
  const enough = fresh && (step === 'research' || old!.studies.length > 0 || !geminiKey());
  if (!o.force && (enough || (step === 'script' && old))) return old;
  // 조사는 웹 검색 시간이 길어 목록 + 이미 분석해 둔 영상만, 기획부터 영상을 새로 뜯어봄
  const t = await collectTrend({ kind: c.content_kind, queries, studies: o.studies ?? (step === 'research' ? 0 : 3), budgetMs: o.budgetMs ?? 70_000, contentId: c.id });
  const { error } = await sbAdmin().from('contents').update({ trend: t }).eq('id', c.id);
  if (error) t.notes.push('분석을 저장하지 못했습니다 — Supabase 에서 026_trends.sql 을 실행하세요');
  return t;
}

/** 매일 새벽: 종류별 인기 영상을 미리 분석해 둠 (아침 조사가 바로 씀) */
export async function warmTrends(limitMs = 270_000) {
  const t0 = Date.now(); const out: any[] = [];
  for (const kind of TREND_KINDS) {
    const left = limitMs - (Date.now() - t0);
    if (left < 30_000) { out.push({ kind, skipped: '시간 부족 — 내일 이어서' }); continue; }
    try { const t = await collectTrend({ kind, studies: 3, budgetMs: Math.min(80_000, left - 10_000) }); out.push({ kind, videos: t.videos.length, studies: t.studies.length, notes: t.notes }); }
    catch (e: any) { out.push({ kind, error: e.message }); }
  }
  await sbAdmin().from('trend_cache').delete().lt('fetched_at', new Date(Date.now() - 130 * DAY).toISOString());
  return out;
}
