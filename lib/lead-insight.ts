/**
 * DB(신청) 기반 영상 분석 → SOP 자동 학습 (v51)
 *
 * 1) 숏폼 코드별 신청(DB) 수(홈페이지 → syncLeads → contents.lead_stats)와 조회수를 모아
 *    "어떤 영상에서 DB 가 나왔는지" 순위를 만든다 (DB 수 → 1천 조회당 DB 순).
 * 2) 상위 · 하위 영상의 기획(9장면 구성) · 대사 · 훅 · 채널 카피 · 링크 자리(인스타 첫 댓글 · 유튜브 설명 …)를 AI 가 비교 분석
 *    → 이기는 패턴 / 지는 패턴 / 단계별(기획 · 대사 · 카피 · 정보글) 보완점을 lead_insights 에 기록.
 * 3) 단계별 보완점을 근거(상위 영상 산출물)와 함께 SOP 보완 제안으로 만든다.
 *    설정 learn_mode=auto 면 안전한 변경은 바로 반영, 아니면 [SOP › 제안]에서 사람이 반영.
 * 실행: 매일 크론(설정 lead_learn_days 마다, 기본 7일) · 성과 화면 [DB 분석 · SOP 학습 지금]
 */
import { ask } from './llm';
import { getSop } from './sop';
import { getSettings } from './settings';
import { sbAdmin } from './supabase/server';
import { applyProposal } from './learn';
import { isSafeAuto, sanitizeChanges } from './sop-merge';
import { notify } from './notify';
import { stepDef, type StepKey } from './steps';

const clip = (v: any, n: number) => { const s = typeof v === 'string' ? v : JSON.stringify(v ?? ''); return s.length > n ? `${s.slice(0, n)}…` : s; };
const KIND_KO: Record<string, string> = { briefing: '공고 브리핑', tip: '팁', post_only: '글만' };

export type RankRow = {
  content_id: string; code: string; topic: string; kind: string; leads: number; views: number; per_1k: number | null;
  detail: string; age_days: number; published_at: string | null;
};

/** 숏폼별 DB · 조회 순위 (게시 후 min_age 일 지난 것만) */
export async function leadRanking(o: { days?: number; minAge?: number } = {}) {
  const days = o.days ?? 60, minAge = o.minAge ?? 3;
  const db = sbAdmin();
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data: cs } = await db.from('contents')
    .select('id, slug, topic, track_code, lead_stats, published_at, created_at, content_kind, plan, script, copy, post, editorial')
    .not('track_code', 'is', null).gte('created_at', since).order('created_at', { ascending: false }).limit(200);
  const ids = (cs || []).map((c: any) => c.id);
  const { data: posts } = ids.length ? await db.from('channel_posts').select('content_id, platform, metrics').in('content_id', ids) : { data: [] as any[] };
  const views = new Map<string, number>();
  for (const p of posts || []) views.set(p.content_id, (views.get(p.content_id) || 0) + Number(p.metrics?.views || 0));
  const rows: (RankRow & { c: any })[] = [];
  for (const c of cs || []) {
    const at = c.published_at || c.created_at;
    const age = (Date.now() - Date.parse(at)) / 864e5;
    if (!c.published_at && !(c.lead_stats?.total > 0)) continue; // 아직 게시 안 된 것 제외 (DB 가 있으면 포함)
    if (age < minAge && !(c.lead_stats?.total > 0)) continue;
    const ls = c.lead_stats || { total: 0, by_channel: {} };
    const v = views.get(c.id) || 0;
    const det = Object.entries((ls.by_detail || ls.by_channel || {}) as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} ${n}`).join(' · ');
    rows.push({
      c, content_id: c.id, code: c.track_code, topic: c.topic || c.slug, kind: c.content_kind || 'briefing',
      leads: Number(ls.total || 0), views: v, per_1k: v >= 100 ? Math.round((Number(ls.total || 0) / v) * 100000) / 100 : null,
      detail: det, age_days: Math.round(age), published_at: c.published_at,
    });
  }
  rows.sort((a, b) => b.leads - a.leads || (b.per_1k ?? -1) - (a.per_1k ?? -1) || b.views - a.views);
  return rows;
}

/** 분석에 넣을 영상 요약: 구성(9장면 역할 · 자막) · 대사 · 훅 · 카피 · 정보글 제목 */
function digestContent(r: RankRow & { c: any }) {
  const c = r.c;
  const beats = (c.plan?.structure || []).map((x: any) => `${x.beat || x.role || ''}:${clip(x.caption || x.on_screen || x.purpose || '', 40)}`).join(' / ');
  const narr = (c.script?.scenes || []).map((x: any) => x.narration).filter(Boolean).join(' ');
  return [
    `■ #${r.code} 「${clip(r.topic, 60)}」 [${KIND_KO[r.kind] || r.kind}] DB ${r.leads}건 · 조회 ${r.views}${r.per_1k != null ? ` · 1천 조회당 ${r.per_1k}` : ''}${r.detail ? ` · 들어온 자리: ${r.detail}` : ''}`,
    c.plan?.hook ? `훅: ${clip(c.plan.hook, 120)}` : '',
    beats ? `구성: ${clip(beats, 500)}` : '',
    narr ? `대사: ${clip(narr, 600)}` : '',
    c.copy?.youtube?.title ? `유튜브 제목: ${clip(c.copy.youtube.title, 80)} · 첫 줄: ${clip(c.copy.youtube.short || '', 80)}` : '',
    c.copy?.instagram?.short ? `인스타 첫 줄: ${clip(c.copy.instagram.short, 80)} · 링크 이름: ${clip(c.copy.link_labels || '', 60)}` : '',
    c.post?.title ? `정보글: ${clip(c.post.title, 80)}` : '',
  ].filter(Boolean).join('\n');
}

const STEPS_LEARN: StepKey[] = ['plan', 'script', 'copy', 'post'];

/** DB 분석 실행 → 리포트 저장 → 단계별 SOP 보완 제안 */
export async function runLeadInsight(o: { days?: number; force?: boolean; propose?: boolean } = {}) {
  const s: any = await getSettings();
  const days = o.days ?? Number(s.lead_learn_lookback || 60);
  const rows = await leadRanking({ days });
  const withViews = rows.filter((r) => r.views > 0 || r.leads > 0);
  const totalLeads = rows.reduce((a, r) => a + r.leads, 0);
  if (withViews.length < 3 && !o.force) throw new Error(`분석할 영상이 부족합니다 (게시 · 조회가 있는 영상 ${withViews.length}편 — 3편 이상 필요)`);
  if (totalLeads < 1 && !o.force) throw new Error('기간 안에 숏폼으로 들어온 DB 가 아직 없습니다');

  const top = withViews.filter((r) => r.leads > 0).slice(0, 5);
  const bottom = withViews.filter((r) => r.leads === 0 && r.views >= 300).sort((a, b) => b.views - a.views).slice(0, 4);
  const mid = withViews.filter((r) => !top.includes(r) && !bottom.includes(r)).slice(0, 3);

  const sops = await Promise.all(STEPS_LEARN.map((st) => getSop(st)));
  const res = await ask<any>({
    system: `당신은 '오늘의 정책자금' 숏폼 채널의 퍼포먼스 분석가이자 SOP 편집자입니다. 목표는 조회수가 아니라 홈페이지 신청(DB)입니다.
- DB 가 나온 영상과 안 나온 영상(조회는 있었는데 DB 0)의 구성 · 대사 · 훅 · 카피 · 링크 자리를 비교해, DB 를 만든 원인을 구체적으로 찾습니다.
- 우연(표본 1편)과 패턴(2편 이상 공통)을 구분합니다. 근거 영상 코드(#코드)를 반드시 붙입니다.
- 사실 정확성 · 출처 · 과장 금지 규칙은 절대 느슨하게 하지 않습니다. 9장면 브리핑 틀(핵심·장점 → … → 내 조건 확인) 자체는 바꾸지 않고, 장면 안의 내용 · 표현 · 강조를 보완합니다.
- SOP 보완은 한 줄 = 한 구체적 지시. 단계마다 최대 4개, 근거가 부족하면 비웁니다. modify/remove 의 target 은 현재 SOP 줄을 그대로 복사합니다.`,
    prompt: `## 기간 ${days}일 · 영상 ${rows.length}편 · 숏폼 DB ${totalLeads}건

## DB 가 나온 영상 (많은 순)
${top.map(digestContent).join('\n\n') || '(없음)'}

## 조회는 있었지만 DB 가 없는 영상
${bottom.map(digestContent).join('\n\n') || '(없음)'}

## 중간
${mid.map(digestContent).join('\n\n') || '(없음)'}

## 현재 SOP (단계별)
${STEPS_LEARN.map((st, i) => `### ${stepDef(st).no} ${stepDef(st).label} (${st})\n${clip(sops[i].content, 2200)}`).join('\n\n')}

JSON 스키마:
{
  "summary": "운영자에게 보여줄 3문장 — 무엇이 DB 를 만들었고 무엇을 바꾸는지",
  "winning": [{ "pattern": "DB 영상들의 공통점", "evidence": ["#코드"] }],
  "losing": [{ "pattern": "DB 없는 영상들의 공통점", "evidence": ["#코드"] }],
  "hooks": ["DB 로 이어진 훅 · 첫 줄 표현 (실제 문장)"],
  "link_spots": "어느 링크 자리(인스타 첫 댓글 · 유튜브 설명 · 고정 댓글 · 프로필 · 검색)가 DB 를 많이 만들었고 무엇을 시사하는지",
  "recommendations": ["다음 영상 기획 · 편성에 줄 구체적 권고 3~5개"],
  "by_step": {
    "plan":   [{ "op": "add | modify | remove", "section": "집중 포인트 | 체크리스트 | 금지", "target": "", "text": "", "reason": "DB 근거", "evidence": ["#코드"] }],
    "script": [],
    "copy":   [],
    "post":   []
  }
}`,
    maxTokens: 6000, chain: s.llm_chain, task: 'learn', meta: { refTable: 'lead_insights' },
  });
  const rep = res.data || {};
  const db = sbAdmin();
  const ranking = rows.slice(0, 40).map(({ c, ...r }) => r);
  const { data: ins, error } = await db.from('lead_insights').insert({
    period_days: days, contents: rows.length, leads: totalLeads, summary: rep.summary || '', report: rep, ranking, provider: `${res.provider}/${res.model}`,
  }).select().single();
  if (error) throw new Error(`${error.message} — 공장 Supabase 에 setup/supabase-all-in-one.sql(021) 실행 필요`);

  // 단계별 SOP 보완 제안 (근거 = DB 상위 영상)
  const proposals: any[] = [];
  if (o.propose !== false) {
    const evidenceIds = top.map((r) => r.content_id);
    for (const [i, st] of STEPS_LEARN.entries()) {
      const changes = sanitizeChanges((rep.by_step?.[st] || []).map((x: any) => ({ ...x, evidence: [] })), s.banned_phrases || []);
      if (!changes.length) continue;
      const { data: row, error: e2 } = await db.from('sop_proposals').insert({
        step: st, kind: 'patch', base_content: sops[i].content, changes,
        patterns: [...(rep.winning || []), ...(rep.losing || []).map((x: any) => ({ ...x, pattern: `(DB 없음) ${x.pattern}` }))].slice(0, 8),
        summary: `[DB 분석 #${ins.id}] ${rep.summary || ''}`.slice(0, 900), exemplar_ids: [], provider: `${res.provider}/${res.model}`,
        stats: { source: 'leads', insight_id: ins.id, leads: totalLeads, contents: rows.length, top: top.map((r) => ({ code: r.code, leads: r.leads })), evidence_contents: evidenceIds },
      }).select().single();
      if (e2) { proposals.push({ step: st, error: e2.message }); continue; }
      let auto: number[] = [];
      if (s.learn_mode === 'auto') {
        const safe = changes.map((c, k) => (isSafeAuto(c) ? k : -1)).filter((k) => k >= 0);
        if (safe.length) { try { auto = (await applyProposal(row.id, { selected: safe, by: 'auto', note: 'DB 분석 자동 반영 (안전한 변경만)' })).applied || []; } catch { /* 사람 검토로 */ } }
      }
      if (!auto.length) await notify('sop_proposal', { step: st, extra: { proposal: row } });
      proposals.push({ step: st, proposal_id: row.id, changes: changes.length, auto_applied: auto.length });
    }
    await db.from('lead_insights').update({ proposals }).eq('id', ins.id);
  }
  return { insight: { ...ins, proposals }, ranking };
}

/** 크론: 마지막 분석 후 lead_learn_days(기본 7) 지났고, 그 뒤로 새 DB 가 있으면 실행 */
export async function leadInsightSweep() {
  const s: any = await getSettings();
  if (s.learn_mode === 'off' || s.lead_learn === false) return { skipped: '꺼짐' };
  const db = sbAdmin();
  const { data: last } = await db.from('lead_insights').select('id, created_at, leads').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const every = Number(s.lead_learn_days || 7);
  if (last && Date.now() - Date.parse(last.created_at) < every * 864e5) return { skipped: `${every}일 주기` };
  const rows = await leadRanking({ days: Number(s.lead_learn_lookback || 60) });
  const total = rows.reduce((a, r) => a + r.leads, 0);
  if (last && total <= Number(last.leads || 0)) return { skipped: '새 DB 없음' };
  try { const r = await runLeadInsight(); return { id: r.insight.id, proposals: r.insight.proposals }; }
  catch (e: any) { return { skipped: e.message }; }
}
