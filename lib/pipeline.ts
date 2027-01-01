import { gateStep } from './site-gate';
import { siteUrl } from './secrets';
import { StopError, watchStep } from './stop';
import { limitsOf } from './limits';
import { BRIEFING_BEATS, NEWS_ROLE_LAYOUT, NEWS_ROLES, beatOf, beatsFor, flowKind, flowOrder, isTipKind, orderOf, FLOW_META , charRange, fitRole, goodFlow, freeFlow, ALT_ROLES } from './motion-guide';
import { markUsed, referenceBlock } from './references';
import { markSamplesUsed, sampleBlock, samplesFor } from './script-samples';
import { ask, type Usage } from './llm';
import { USER, buildSystem, reviewPrompt } from './prompts';
import { sbAdmin } from './supabase/server';
import { logUsage } from './usage';
import { charLen, parseSlots, validate } from './landing';
import { caseValues, casePositions, isCaseKey, rankCases, type CaseField, type LandingCase } from './cases';
import { styleFor, type StyleRow } from './styles';
import { applyStyle, cleanLayers } from './video-style';
import { getSop, type Sop } from './sop';
import { getOutput, getSettings } from './settings';
import { notify } from './notify';
import { fewShotBlock, judgeCandidates, learnCounts, recordEditExemplar } from './learn';
import { exportNow, exportRun } from './export';
import { recordSopUse, sopHash } from './sop';
import { editorialBrief, noveltyChecks } from './editorial';
import { siteLinks } from './tpf-site';
import { isoKst, parseDeadline } from './deadline';
import { copyHypeFindings, aiIshFindings, yoCount } from './korean-voice';
import { rhythmFindings, hookScoreFindings, scoreTotal, convertFindings } from './copy-craft';
import { assignLooks } from './looks';
import { polishScript } from './polish';
import { trendFor } from './trends';
import { copiedFrom, trendBlock } from './trend-core';
import { markPhrasesUsed, phrasesFor, repeatChecks } from './phrases';
import { cleanSheet, sheetFindings } from './landing-sheet';
import { rankForReview, finalizeReview, reviewResearchFindings, reviewTextFindings } from './review-story';
import { ensurePlanBeats, ensureScriptBeats, numToken, fillerScene } from './briefing-fill';
import { BUILTIN_STYLES, DEFAULT_STYLE_KEY } from './video-style';
export { getOutput, getSettings };
import { STEP_DEFS, STEP_KEYS, downstream, stepDef, type StepKey } from './steps';
import type { Settings, StepRow } from './types';

type Check = { level: 'error' | 'warn' | 'ok'; msg: string };

export function landingLink(s: Settings, slug: string, source: 'youtube' | 'instagram' | 'blog') {
  const medium = source === 'youtube' ? 'shorts' : source === 'instagram' ? 'reels' : 'post';
  return `${siteUrl(s)}/l/${slug}?utm_source=${source}&utm_medium=${medium}&utm_campaign=${slug}`;
}

/** 오늘 날짜 기반 slug: 2026-11-12-a1b2 */
export function newSlug() {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  return `${d}-${Math.random().toString(36).slice(2, 6)}`;
}

async function log(contentId: string, step: string, status: string, message?: string) {
  await sbAdmin().from('jobs').insert({ content_id: contentId, step, status, message });
}

const charsNoSpace = (s: string) => (s || '').replace(/\s/g, '').length;
const now = () => new Date().toISOString();
const add = (a: Usage, b: Usage) => ({ input: a.input + b.input, output: a.output + b.output });

// ── 단계 행 ─────────────────────────────────────────────────────────
export async function ensureSteps(contentId: string): Promise<Record<StepKey, StepRow>> {
  const db = sbAdmin();
  await db.from('steps').upsert(STEP_KEYS.map((step) => ({ content_id: contentId, step })), { onConflict: 'content_id,step', ignoreDuplicates: true });
  const { data } = await db.from('steps').select('*').eq('content_id', contentId);
  return Object.fromEntries((data || []).map((r: any) => [r.step, r])) as any;
}

/** 이 단계에서 쓴 API 비용 합계 (후보·채점·글자수 축약·AI 검수·렌더·업로드 전부 = 사용 기록부 기준) */
export async function stepCost(contentId: string, step: string): Promise<number> {
  const { data } = await sbAdmin().from('usage_log').select('cost_usd').eq('content_id', contentId).eq('step', step);
  return Math.round((data || []).reduce((n: number, r: any) => n + Number(r.cost_usd || 0), 0) * 1e6) / 1e6;
}

async function setStep(contentId: string, step: StepKey, patch: Record<string, any>) {
  const { error } = await sbAdmin().from('steps').update(patch).eq('content_id', contentId).eq('step', step);
  if (error) throw new Error(error.message);
}

/** 현황판용: 첫 미승인 단계를 contents.current_step 에 기록 */
export async function syncCurrent(contentId: string) {
  const rows = await ensureSteps(contentId);
  const cur = STEP_KEYS.find((k) => rows[k]?.state !== 'approved') || 'done';
  await sbAdmin().from('contents').update({ current_step: cur }).eq('id', contentId);
  return cur;
}

/** 상위 산출물이 바뀌면 그것을 읽는 하위 단계를 '재작업 필요'로 */
async function markStale(contentId: string, step: StepKey) {
  const ds = downstream(step);
  if (!ds.length) return;
  await sbAdmin().from('steps').update({ state: 'stale', decided_by: null, decided_at: null })
    .eq('content_id', contentId).in('step', ds).in('state', ['approved', 'review', 'rejected']);
}

// ── 산출물 읽기/쓰기 ────────────────────────────────────────────────
// ── 코드 규칙 검사 (md 로 바뀌지 않는 기계 규칙) ─────────────────────
export function lint(step: StepKey, out: any, c: any, s: Settings, extra: { slots?: any[] } = {}): Check[] {
  const r: Check[] = [];
  const err = (msg: string) => r.push({ level: 'error', msg });
  const warn = (msg: string) => r.push({ level: 'warn', msg });
  const text = JSON.stringify(out ?? '');
  for (const b of s.banned_phrases || []) if (b && text.includes(b)) err(`금지 표현 포함: "${b}"`);

  if (step === 'research') {
    const facts = out?.facts || [];
    if (facts.length < 3) warn(`근거 fact ${facts.length}개 (3개 이상 권장)`);
    const noSrc = facts.filter((f: any) => !/^https?:\/\//.test(f.source_url || '')).length;
    if (noSrc) err(`출처 URL 없는 fact ${noSrc}개`);
    if (c?.content_kind === 'review') {
      // 고객 후기: 실제 사례 · 원문 숫자만 (일반 장점 fact 는 출처 권장)
      r.splice(0, r.length, ...r.filter((x) => !/출처 URL 없는 fact|근거 fact/.test(x.msg)));
      for (const m of reviewResearchFindings(out)) (m.level === 'error' ? err : warn)(m.msg);
    } else if (c?.content_kind === 'info') {
      // 정보 · 체크 영상: 공고 대신 체크 3개 + 근거 · 신청 유도 표현 금지
      const ch = out?.info?.checks || [];
      if (ch.length < 3) err(`체크 항목이 ${ch.length}개 (3개 필요)`);
      const noSrc2 = ch.filter((x: any) => !String(x?.source || '').trim()).length;
      if (noSrc2) warn(`근거(source) 없는 체크 ${noSrc2}개`);
      if (!out?.info?.hook?.question) warn('질문 오프닝(info.hook.question) 비어 있음');
    } else if (c?.content_kind === 'issue') {
      const v = out?.issue || {};
      if (!v.hook?.line) err('소식 한 줄(issue.hook.line)이 비어 있음');
      if (!v.fund?.name) err('연결되는 정책자금(issue.fund.name)이 없음');
      if (!String(v.bridge || '').trim()) warn('소식과 자금을 잇는 한 문장(issue.bridge)이 없음 — 연결이 억지일 수 있음');
      if (!v.fact?.value) warn('소식의 공식 숫자(issue.fact)가 없음 — 숫자 장면 대신 기사 카드로 나갑니다');
      else if (!/^https?:\/\//.test(String(v.fact.url || '')) || !v.fact.source || !v.fact.period) err('소식 숫자에 출처 · 기준 시점 · 주소가 없음');
      if (/확인 필요/.test(String(v.fund?.status || ''))) warn('연결되는 자금의 접수 상태를 확인하지 못함 — 게시 전 기관 안내 확인');
      if (/마감|종료|소진/.test(String(v.fund?.status || ''))) err('연결되는 자금이 지금 신청할 수 없는 상태');
    } else if (c?.content_kind === 'tip') {
      // 팁 영상: 특정 공고 · 마감 대신 팁 3개 + 근거
      const tips = out?.tip?.tips || [];
      if (tips.length < 3) err(`팁이 ${tips.length}개 (3개 필요)`);
      const noTipSrc = tips.filter((x: any) => !String(x?.source || '').trim()).length;
      if (noTipSrc) warn(`근거(source) 없는 팁 ${noTipSrc}개`);
      if (!out?.tip?.hook?.benefit) warn('팁 오프닝(tip.hook.benefit) 비어 있음');
    } else {
    if (!out?.program?.deadline) warn('접수 마감/기간이 비어 있음');
    // 지난 공고 차단: 마감이 이미 지났거나 상태가 마감 · 취소면 승인 불가
    const pg = out?.program || {};
    const dl = isoKst(pg.deadline_iso) || parseDeadline(pg.deadline);
    if (dl && Date.parse(dl) < Date.now()) err(`이미 접수가 끝난 공고 (마감 ${String(pg.deadline_iso || pg.deadline)}) — 진행 중 · 예정 공고로 다시 조사`);
    if (/마감|종료|취소|소진/.test(String(pg.status || ''))) err(`공고 상태가 '${pg.status}' — 진행 중 · 예정 공고만 다룹니다`);
    if (!/^https?:\/\//.test(String(pg.url || ''))) warn('공고 원문 주소(program.url) 없음 — 마감 · 변경 확인이 어려움');
    const pastCands = (out?.candidates || []).filter((x: any) => { const d = isoKst(x.deadline_iso); return d && Date.parse(d) < Date.now(); }).length;
    if (pastCands) warn(`후보 중 마감 지난 공고 ${pastCands}개`);
    // 숏폼 9장면 재료
    const bf = out?.briefing || {};
    const gaps = [
      !bf.hook?.benefit && '핵심·장점', !(bf.eligibility || []).filter(Boolean).length && '요건·자격', !bf.limit?.value && '최대 한도',
      !bf.rate?.min && '금리', !(bf.businesses || []).filter(Boolean).length && '해당 사업자', !(bf.schedule || []).filter((x: any) => x?.date).length && '접수 일정',
    ].filter(Boolean);
    if (!out?.briefing) warn('숏폼 9장면 재료(briefing) 없음 — 기획이 빈 장면을 기관 인용 등으로 채웁니다');
    else if (gaps.length) warn(`9장면 재료 빈 칸: ${gaps.join(', ')} (공고에 없으면 정상 — 대사가 공고 표현으로 대체)`);
    }
  }
  if (step === 'plan') {
    c = { ...c, plan: out };
    const copied = copiedFrom([out?.working_title, out?.chosen_hook, ...(out?.structure || []).map((x: any) => x.screen?.headline)], c?.trend);
    if (copied.length) err(`인기 영상 문장과 겹침: "${copied[0]}" — 형식만 참고하고 문장은 새로 쓰세요`);
    const st = out?.structure || [];
    const sum = st.reduce((n: number, x: any) => n + Number(x.seconds || 0), 0);
    if (sum < 38 || sum > 48) warn(`장면 합계 ${sum}초 (40~46 권장)`);
    for (const m of beatChecks(st, s, c?.content_kind, [], c)) (m.level === 'error' ? err : warn)(m.msg);
    if (/(이유|방법|조건|가지)(는|은|를|을)?\s*(세|네|다섯|\d)?\s*(가지)?\s*(입니다|있습니다|정리됩니다|정리했습니다)[.]?$/.test(String(out?.chosen_hook || ''))) warn('첫 문장이 주제 소개에 그침 — 의외의 사실 · 손해 · 결과로 열고 답은 다음 장면에');
    for (const a of aiIshFindings([out?.chosen_hook, ...st.map((x: any) => x.caption)])) warn(`훅·자막에 AI 티 나는 표현: ${a}`);
    if (!out?.pmm) warn('PMM 한 줄(누가 · 무엇을 해서 · 어떻게 되나)이 없음 — 메시지가 흩어질 수 있음');
    for (const m of hookScoreFindings(out?.hook_options, '기획 훅')) warn(m);
    const noScreen = st.filter((x: any) => !x.screen?.headline).map((x: any) => x.id);
    if (noScreen.length) warn(`화면 제목(screen.headline)이 없는 장면: ${noScreen.join(', ')} — 콘티가 비어 보임`);
    const longCap = st.filter((x: any) => charLen(x.caption || '') > 20).map((x: any) => x.id);
    if (longCap.length) warn(`20자 넘는 자막: ${longCap.join(', ')}`);
    const fp = st.filter((x: any) => x._filled).map((x: any) => beatOf(x.beat)?.label);
    if (fp.length) warn(`AI 가 빠뜨려 조사 내용으로 자동 보충한 장면: ${fp.join(', ')} — 문구 확인`);
  }
  if (step === 'script') {
    const sc = out?.scenes || [];
    const total = sc.reduce((n: number, x: any) => n + charsNoSpace(x.narration), 0);
    // 정보 영상: 신청 유도 표현이 들어가면 경고
    if (c?.content_kind === 'info') {
      const push = sc.map((x: any) => `${x.narration} ${(x.captions || []).join(' ')} ${JSON.stringify(x.on_screen || {})}`).join(' ').match(/신청하세요|지금 신청|무료\s*진단|상담\s*받|마감\s*임박|서두르|놓치지 마|지금 바로/g);
      if (push?.length) warn(`정보 영상인데 신청 유도 표현: ${[...new Set(push)].join(', ')} — 저장 · 정보글 안내로 바꾸세요`);
    }
    // 장면을 빼거나 더했으면 글자 기준도 장면 수에 맞춤 (9장면 = 230~290자)
    const edited = (Array.isArray(out?.dropped) && out.dropped.length) || out?.added || sc.length !== 9;
    const r = edited ? Math.max(0.3, sc.length / 9) : 1;
    const [eLo, eHi, wLo, wHi] = [200, 320, 230, 290].map((x) => Math.round(x * r));
    if (total < eLo || total > eHi) err(`내레이션 ${total}자 (${wLo}~${wHi}자 필요 · ${sc.length}장면)`);
    else if (total < wLo || total > wHi) warn(`내레이션 ${total}자 (${wLo}~${wHi} 권장 · ${sc.length}장면)`);
    if (c?.content_kind === 'review') {
      const shown = sc.flatMap((x: any) => [x.narration, ...(x.captions || []), x.on_screen?.headline, x.on_screen?.sub, x.on_screen?.value && `${x.on_screen.value}${x.on_screen.unit || ''}`, ...(x.on_screen?.items || [])]);
      for (const m of reviewTextFindings(shown, c.research?.review?.source, { needDisclosure: true })) (m.level === 'error' ? err : warn)(m.msg);
    }
    const copied = copiedFrom(sc.flatMap((x: any) => [x.narration, ...(x.captions || []), x.on_screen?.headline]), c?.trend);
    if (copied.length) err(`인기 영상 문장과 겹침: "${copied[0]}" — 형식만 참고하고 문장은 새로 쓰세요`);
    const yo = ['review', 'tip', 'info', 'issue'].includes(c?.content_kind) ? 0 : yoCount(sc.map((x: any) => x.narration));
    if (yo > 1) warn(`'~요' 체 문장 ${yo}개 — 언론사 브리핑체(~습니다/~입니다)로`);
    for (const m of beatChecks(sc, s, c?.content_kind, Array.isArray(out?.dropped) ? out.dropped : [], c)) (m.level === 'error' ? err : warn)(m.msg);
    const ai = aiIshFindings(sc.flatMap((x: any) => [x.narration, ...(x.captions || [])]));
    if (ai.length >= 3) err(`AI 티 나는 표현 ${ai.length}개: ${ai.slice(0, 4).join(' · ')} — 사람이 말하듯 다시`);
    else for (const a of ai) warn(`AI 티 나는 표현: ${a}`);
    const longSent = sc.flatMap((x: any) => String(x.narration || '').split(/(?<=[.?])\s+/)).filter((t: string) => charsNoSpace(t) > 38);
    if (longSent.length) warn(`긴 문장 ${longSent.length}개 (공백 제외 38자 넘음 — 끊어 말하기): "${String(longSent[0]).slice(0, 30)}…"`);
    for (const m of rhythmFindings(sc.map((x: any) => x.narration), 60).filter((x) => !x.startsWith('긴 문장'))) warn(`문장 흐름: ${m}`);
    const fs = sc.filter((x: any) => x._filled).map((x: any) => beatOf(x.beat)?.label);
    if (fs.length) warn(`AI 가 빠뜨려 조사 내용으로 자동 보충한 장면: ${fs.join(', ')} — 문구 확인`);
    const noOn = sc.filter((x: any) => !x.on_screen?.headline).map((x: any) => x.id);
    if (noOn.length) warn(`화면 글(on_screen.headline)이 없는 장면: ${noOn.join(', ')}`);
    const st = sc.find((x: any) => x.beat === 'limit');
    if (st && !/\d/.test(String(st.on_screen?.value || ''))) warn('최대 한도 장면에 숫자(value)가 없음');
    const tl = sc.find((x: any) => x.beat === 'schedule');
    if (tl && (tl.on_screen?.items || []).length < 2) warn('접수 일정 장면 items 2줄 미만');
    const long = sc.flatMap((x: any) => x.captions || []).filter((t: string) => charLen(t) > 20).length;
    if (long) warn(`20자 넘는 자막 ${long}줄 (하단 자막 한 줄 20자 이내)`);
    const many = sc.filter((x: any) => (x.captions || []).length > 2).map((x: any) => x.id);
    if (many.length) warn(`자막이 3줄 이상인 장면: ${many.join(', ')} (뉴스 하단 자막은 장면당 1~2줄)`);
    const noRole = sc.filter((x: any) => !NEWS_ROLES.includes(x.role)).map((x: any) => x.id);
    if (noRole.length) warn(`role 이 없거나 뉴스 흐름에 없는 장면: ${noRole.join(', ')}`);
    const planIds = (c.plan?.structure || []).map((x: any) => x.id).join(',');
    if (planIds && planIds !== sc.map((x: any) => x.id).join(',')) warn('장면 id 가 기획과 다름');
  }
  if (step === 'offer') {
    if (!out?.event_name) err('이벤트명이 비어 있음');
    if (out?.deadline_label && !out?.deadline_source) err('마감 문구에 근거(deadline_source)가 없음');
    if (!/심사/.test(out?.disclaimer || '')) warn('유의 문구에 "심사" 안내가 없음');
    if (charLen(out?.cta || '') > 14) warn('버튼 문구 14자 초과');
    // 홈페이지 오늘의 랜딩 카운트다운 = 이 마감일 (지나면 홈페이지에서 자동으로 숨김)
    const dl = isoKst(out?.deadline_iso) || isoKst(c.research?.program?.deadline_iso) || parseDeadline(c.research?.program?.deadline);
    if (!dl) warn('마감일(deadline_iso) 없음 — 홈페이지 랜딩에 카운트다운 없이 21일 노출');
    else if (Date.parse(dl) < Date.now()) err('마감일이 이미 지남 — 홈페이지 랜딩이 바로 마감 처리됩니다');
  }
  if (step === 'landing') {
    // (이벤트 단계 없음) 홈페이지 오늘의 랜딩 카운트다운 = 공고 마감일
    const dl = isoKst(c.research?.program?.deadline_iso) || parseDeadline(c.research?.program?.deadline);
    if (!dl) warn('공고 마감일 없음 — 홈페이지 랜딩에 카운트다운 없이 21일 노출');
    else if (Date.parse(dl) < Date.now()) err('공고 마감일이 이미 지남 — 홈페이지 랜딩이 바로 마감 처리됩니다');
    if (out?.site && !/심사/.test(String(out.site.disclaimer || ''))) warn('유의 문구(site.disclaimer)에 "심사" 안내가 없음');
    if (out?.site?.cta && charLen(out.site.cta) > 14) warn('신청 버튼 문구 14자 초과');
    { const txt = Object.values(out || {}).map((v: any) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' / ');
      for (const m of convertFindings(txt)) warn(`전환: ${m}`);
      if (out?.site?.cta && !/확인|진단|받기|조회|알아보기|계산/.test(out.site.cta)) warn(`신청 버튼 "${out.site.cta}" — 얻는 것이 보이게 (예: "내 한도 무료 확인")`);
      if (out?.site && (out.site.faq || []).length < 2) warn('FAQ 2개 미만 — 망설이는 이유(비용 · 신용 · 기존 대출 · 연락 부담)에 답하기'); }
    for (const m of sheetFindings(out?.site?.sheet || null, !!dl)) (m.level === 'error' ? err : warn)(m.msg);
    const all = extra.slots || [];
    const slots = all.filter((x: any) => !isCaseKey(x.key));
    const over = validate(slots, out || {});
    for (const o of over) err(`슬롯 ${o.key}: ${o.len}/${o.max}자 초과`);
    for (const o of validate(all.filter((x: any) => isCaseKey(x.key)), out || {})) warn(`후기 ${o.key}: 원문 ${o.len}/${o.max}자 — 카드에서 넘칠 수 있음 (사례 원문은 자르지 않음)`);
    if (all.some((x: any) => isCaseKey(x.key)) && !all.filter((x: any) => isCaseKey(x.key)).some((x: any) => (out || {})[x.key])) warn('실제 사례 목록이 비어 후기 카드는 템플릿 기본 후기 그대로입니다 — [실제 사례]에 등록하세요');
    const empty = slots.filter((x) => !(out || {})[x.key] && !/^\(선택\)/.test(x.label)).length;
    if (empty) err(`비어 있는 슬롯 ${empty}개`);
    const thin = slots.filter((x) => x.max && (out || {})[x.key] && charLen(out[x.key]) < x.max * 0.4).length;
    if (thin) warn(`최대 글자수의 40% 미만인 슬롯 ${thin}개 (레이아웃이 빌 수 있음)`);
  }
  if (step === 'design') {
    const ids = (c.script?.scenes || []).map((x: any) => x.id);
    const got = (out?.scenes || []).map((x: any) => x.id);
    const miss = ids.filter((i: string) => !got.includes(i));
    if (miss.length) err(`디자인 없는 장면: ${miss.join(', ')}`);
    const news = out?.template === 'news';
    for (const x of out?.scenes || []) {
      const lines = String(x.headline || '').split('\n');
      const maxLine = ['breaking', 'headline', 'cta', 'quote', 'hook'].includes(x.layout) ? 11 : 16;
      if (lines.some((l: string) => charLen(l) > maxLine)) warn(`${x.id}: 제목 한 줄이 ${maxLine}자를 넘음 (화면에서 줄이 밀림)`);
      if (lines.length > 3) warn(`${x.id}: 제목이 3줄 넘음`);
      if (x.layout === 'stat' && !/\d/.test(x.value || '')) warn(`${x.id}: stat 장면에 숫자 value 없음`);
      if (news && x.layout === 'stat' && !x.source) warn(`${x.id}: 숫자 장면에 출처(source) 없음 — 언론사 톤은 출처 표기`);
      if (news && /\p{Extended_Pictographic}/u.test(`${x.headline}${x.sub || ''}${(x.items || []).join('')}`)) warn(`${x.id}: 이모지 사용 (언론사 톤에 맞지 않음)`);
      for (const l of x.layers || []) if (l.y < 240 || l.y > 1420) warn(`${x.id}/${l.id}: 레이어가 안전 영역 밖 (y ${l.y}) — 채널 표시·자막·쇼츠 버튼과 겹칠 수 있음`);
      if (['compare'].includes(x.layout) && (x.items || []).length !== 2) warn(`${x.id}: compare 는 items 2개`);
    }
  }
  if (step === 'copy') {
    const y = out?.youtube || {}; const i = out?.instagram || {};
    if (charLen(y.title || '') > 100) err('유튜브 제목 100자 초과'); else if (charLen(y.title || '') > 45) warn('유튜브 제목 40자 초과');
    if (charLen(y.short || '') > 50) warn(`유튜브 짧은 문구 ${charLen(y.short || '')}자 (50자 이내 — 공장이 50자로 줄임)`);
    if (charLen(i.short || '') > 50) warn(`인스타 짧은 문구 ${charLen(i.short || '')}자 (50자 이내 — 공장이 50자로 줄임)`);
    if (!/https?:\/\//.test(y.comment || '')) err('유튜브 댓글에 링크 없음');
    const ctexts = [y.title, y.short, y.cta, ...(y.points || []), i.short, i.cta];
    const hype = copyHypeFindings(ctexts);
    for (const h of hype) warn(`카피 상투어: ${h}`);
    if (hype.length >= 3) err(`광고 · AI 티 나는 표현 ${hype.length}개 — 다시 씀`);
    if ((y.points || []).length < 3) warn('포인트 3줄(대상 · 한도 · 접수)이 부족함');
    if (!out?.pmm) warn('PMM 한 줄이 없음 — 제목 · 첫 줄 · 포인트가 한 메시지로 묶였는지 확인');
    for (const m of hookScoreFindings(out?.hook_candidates, '채널 훅')) warn(m);
    if (c?.content_kind === 'review') for (const m of reviewTextFindings([y.title, y.short, ...(y.points || []), y.cta, i.short, i.caption], c.research?.review?.source)) (m.level === 'error' ? err : warn)(m.msg);
    if (/^(저희|당사|본 (공고|자금)|이번 공고는|정책자금은)/.test(String(y.short || i.short || '').trim())) warn('첫 줄이 판매자 · 공고 주어(Me 메시지) — 대표님이 주어가 되게');
    for (const m of rhythmFindings([y.short, y.cta, i.short, i.cta], 40)) warn(`카피 흐름: ${m}`);
    // 인스타: 본문엔 링크 없이, 첫 댓글에 짧은 주소
    if (/https?:\/\/|\.co\.kr\/|go\.html/.test(i.caption || '')) warn('인스타 캡션에 링크가 있음 — 본문엔 링크 없이 첫 댓글에 (공장이 다시 조립하면 빠짐)');
    if (!/https?:\/\/|\.[a-z]{2,}\/[a-z]\/[a-z0-9]/i.test(i.first_comment || '')) err('인스타 첫 댓글에 링크 없음');
    if (siteLinks(s, c) && !/go\.html\?c=|\/[ycgi]\/[a-z0-9]{4,24}/.test(`${y.description || ''}${i.first_comment || ''}`)) warn('홈페이지 추적 링크(/y/코드 · /i/코드)가 없음 — 이 숏폼의 DB가 집계되지 않습니다');
    if (charLen(i.caption || '') > 2200) err('인스타 캡션 2,200자 초과');
    if (((i.caption || '').match(/#/g) || []).length > 30) err('해시태그 30개 초과');
  }
  if (step === 'post') {
    const n = charLen(out?.body_markdown || '');
    if (n < 1500) warn(`본문 ${n}자 (2,000자 이상 권장)`);
    if (charLen(out?.title || '') > 36) warn('제목 32자 초과');
    const md = charLen(out?.meta_description || '');
    if (md < 60 || md > 140) warn(`메타 설명 ${md}자 (80~120 권장)`);
    if (!/\|.*\|/.test(out?.body_markdown || '')) warn('표가 없음');
    // 홈페이지 정보글 목차(TOC)는 ## 소제목으로 만들어짐 → 검색 노출 구조
    const h2 = (String(out?.body_markdown || '').match(/^##\s+\S/gm) || []).length;
    if (h2 < 3) warn(`## 소제목 ${h2}개 (목차용 3개 이상 권장)`);
    { const body = String(out?.body_markdown || ''); const nl = (body.match(/\{LINK\}/g) || []).length;
      if (!nl) err('본문에 {LINK}(신청 안내) 없음 — 글의 목적지는 무료 확인 신청');
      for (const m of convertFindings(body, { links: nl, minLinks: 2 })) warn(`전환: ${m}`); }
    if (c?.content_kind === 'review') for (const m of reviewTextFindings([String(out?.body_markdown || ''), out?.title], c.research?.review?.source, { needDisclosure: true })) (m.level === 'error' ? err : warn)(m.msg);
    if ((out?.faq || []).length < 3) warn(`FAQ ${(out?.faq || []).length}개 (3~5개 권장 · 검색 FAQ 구조화 데이터)`);
    if ((out?.keywords || []).length < 3) warn('키워드 3개 미만');
  }
  if (!r.length) r.push({ level: 'ok', msg: '규칙 검사 통과' });
  return r;
}
const hasError = (c: Check[]) => c.some((x) => x.level === 'error');

// ── 생성: 준비(prepare) → LLM 또는 에이전트 → 마무리(finalize) ─────────
/** 브리핑 틀 고정 (설정 briefing_lock, 기본 켬): 9장면 · 언론사 네이비 스타일 · 하단 '정책자금 브리핑' 자막 · 장식 레이어 없음 */
export const briefingLock = (s: any) => s?.briefing_lock !== false;

/** 정책자금 브리핑 9장면 검사 (기획 structure · 대사 scenes 공용) */
function beatChecks(list: any[], s: Settings, kind?: string | null, dropped: string[] = [], c?: any): Check[] {
  const out: Check[] = [];
  // 사람이 대사 편집에서 일부러 뺀 장면(script.dropped)은 틀에서 제외
  const want = flowOrder(orderOf(s, kind, c), kind).filter((k: string) => !dropped.includes(k));
  const first = want[0], last = want[want.length - 1];
  const got = list.map((x: any) => x.beat);
  const miss = want.filter((k) => !got.includes(k));
  if (miss.length) out.push({ level: miss.includes(first) || miss.includes(last) || miss.length > 2 ? 'error' : 'warn', msg: `빠진 장면: ${miss.map((k) => beatOf(k)?.label || k).join(', ')} — ${FLOW_META[flowKind(kind)].title} ${want.length}장면 틀` });
  if (list.length && list[0]?.beat !== first) out.push({ level: 'error', msg: `첫 장면이 ${beatOf(first)?.label}(${first})이 아님` });
  if (list.length && list[list.length - 1]?.beat !== last) out.push({ level: 'error', msg: `마지막 장면이 내 조건 확인(${last})이 아님` });
  const order = got.filter((k: string) => want.includes(k));
  if (order.join() !== want.filter((k) => got.includes(k)).join()) out.push({ level: 'warn', msg: `장면 순서가 틀과 다름: ${order.join(' → ')}` });
  const badRole = list.filter((x: any) => beatOf(x.beat) && beatOf(x.beat)!.role !== x.role && !(ALT_ROLES[x.beat] || []).includes(x.role)).map((x: any) => x.id);
  if (badRole.length) out.push({ level: 'warn', msg: `beat 와 화면 틀(role)이 안 맞는 장면: ${badRole.join(', ')} (공장이 자동으로 맞춤)` });
  return out;
}

/** 장면 목록을 9장면 틀로 정리: beat 없으면 role 로 추정 · role 은 beat 기준 · id 는 s1~ */
function normBeats(list: any[], kind?: string | null): any[] {
  const used = new Set<string>();
  const set = beatsFor(kind);
  return (list || []).map((x: any, i: number) => {
    let b = set.find((y) => y.key === x.beat);
    if (!b) b = set.find((y) => y.role === (x.role === 'hook' ? 'breaking' : x.role) && !used.has(y.key));
    if (b) used.add(b.key);
    return { ...x, id: x.id || `s${i + 1}`, ...(b ? { beat: b.key, role: fitRole(b.key, x.role, x.screen || x.on_screen || {}) } : {}) };
  });
}

/** 후기 장면: case_id 가 있으면 등록 사례 원문(제목 · 대상)으로 교체 — 지어낸 후기 방지 */
function applyCase(os: any, cases: LandingCase[] | undefined) {
  const id = Number(os?.case_id);
  const k = id ? cases?.find((x) => x.id === id) : undefined;
  if (!id) return os;
  if (!k) return { ...os, case_id: null };
  const title = String(k.title || '').trim();
  const half = title.length > 12 ? (() => { const sp = title.lastIndexOf(' ', Math.ceil(title.length / 2) + 2); return sp > 3 ? `${title.slice(0, sp)}\n${title.slice(sp + 1)}` : title; })() : title;
  const who = [`${k.industry || ''}${k.years ? ` ${k.years}년차` : ''} 대표`.trim(), k.fund_type || k.badge1].filter(Boolean).join(' · ');
  return { ...os, case_id: k.id, headline: half, sub: who, source: '' };
}

type Prep = { system: string; prompt: string; webSearch: boolean; maxTokens: number; slots?: any[]; tpl?: any; refs?: number[]; refVideos?: number[]; samples?: number[]; phrases?: number[]; cases?: LandingCase[]; casePos?: Record<number, CaseField[]>; style?: StyleRow; assets?: { id: number; kind: string; url: string; name?: string; note?: string }[]; images?: string[] };
type Gen = { output: any; notes: any; usage: Usage; slots?: any[]; provider?: string; model?: string; tried?: any[]; input?: { system: string; prompt: string }; candidates?: number; pred_score?: number | null; judge?: any; refs?: number[] };

/** 이 단계에서 모델(또는 에이전트)이 받을 지시문 전체 */
async function prepare(step: StepKey, c: any, s: Settings, sop: Sop, feedback?: string | null, attach?: number[]): Promise<Prep> {
  const db = sbAdmin();
  const prev = feedback ? await getOutput(step, c) : undefined;
  const ctx: any = { s, c, prev, feedback };
  const prep: Prep = { system: '', prompt: '', webSearch: step === 'research', maxTokens: step === 'post' ? 10000 : 8000 };

  if (step === 'research') {
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const { data } = await db.from('contents').select('topic, audience:research->>audience').gte('created_at', since).neq('id', c.id).not('topic', 'is', null).limit(30);
    ctx.recentTopics = (data || []).map((x: any) => x.topic);
    ctx.recentAudiences = (data || []).map((x: any) => x.audience || null);
    // 고객 후기 영상: 등록된 실제 사례 목록 (사례가 없으면 만들지 않음)
    if (c.content_kind === 'review') {
      const { data: all, error } = await db.from('landing_cases').select('*').eq('active', true).order('id');
      if (error) throw new Error(`실제 사례를 읽지 못했습니다: ${error.message}`);
      const list = rankForReview((all || []) as LandingCase[]);
      if (!list.length) throw new Error('고객 후기 영상은 등록된 실제 사례가 있어야 만들 수 있습니다 — [실제 사례] 메뉴에서 사례(가능하면 「후기 영상용 이야기」까지)를 등록하세요');
      prep.cases = ctx.cases = list.slice(0, 15);
    }
  }
  if (step === 'landing') {
    const { data: tpl } = await db.from('landing_templates').select('*').eq('is_active', true).maybeSingle();
    if (!tpl) throw new Error('활성 랜딩 템플릿이 없습니다. [랜딩 템플릿] 메뉴에서 등록하세요.');
    prep.tpl = tpl;
    prep.slots = parseSlots(tpl.html);
    // 후기 카드(case{n}_*)는 AI 가 쓰지 않음 → 문구 슬롯만 넘기고, 사례는 목록에서 "고르기"만
    ctx.slots = prep.slots.filter((x: any) => !isCaseKey(x.key));
    const pos = casePositions(prep.slots);
    if (Object.keys(pos).length) {
      const { data: all } = await db.from('landing_cases').select('*').eq('active', true).order('id');
      const list = (all || []) as LandingCase[];
      // 확인 완료(verified) 사례가 있으면 그것만 사용
      prep.cases = ctx.cases = list.some((x) => x.verified) ? list.filter((x) => x.verified) : list;
      prep.casePos = pos;
      ctx.casePositions = Object.keys(pos).length;
    }
  }
  if (step === 'design') {
    const navy = BUILTIN_STYLES.find((x) => x.key === DEFAULT_STYLE_KEY)!;
    // 작업대에서 영상 스타일을 직접 골랐으면(style_key) 그 스타일, 아니면 브리핑 틀 고정 시 언론사 네이비
    prep.style = ctx.style = briefingLock(s) && !(c as any).style_key ? ({ key: navy.key, name: navy.name, style: navy.style } as any) : await styleFor(c);
  }
  // 후기 장면(review): 등록된 실제 사례 (확인 완료가 있으면 그것만)
  if (step === 'plan' || step === 'script') {
    try {
      const { data: all } = await db.from('landing_cases').select('*').eq('active', true).order('id');
      const list = (all || []) as LandingCase[];
      const pool = list.some((x) => x.verified) ? list.filter((x) => x.verified) : list;
      prep.cases = ctx.cases = rankCases(pool, `${c.topic || ''} ${c.research?.topic || ''} ${c.research?.program?.name || ''} ${(c.research?.briefing?.businesses || []).join(' ')}`).slice(0, 20);
    } catch { /* 사례 테이블 없음 */ }
  }
  // 첨부 파일: 기획·대사·디자인은 전체 목록(자료화면 후보), 피드백에 붙인 이미지는 AI 가 직접 봄(비전)
  try {
    const { data: rows } = await db.from('content_assets').select('id, kind, url, name, note, step').eq('content_id', c.id).order('created_at');
    const all = (rows || []) as any[];
    if (['plan', 'script', 'design'].includes(step)) prep.assets = ctx.assets = all;
    const att = all.filter((a) => attach?.includes(a.id));
    if (att.length && feedback) {
      prep.images = att.filter((a) => a.kind === 'image').map((a) => a.url).slice(0, 8);
      ctx.feedback = `${feedback}\n\n[피드백 첨부] ${att.map((a) => `${a.kind === 'video' ? '영상' : '이미지'} #${a.id} ${a.name || ''}${a.note ? ` (${a.note})` : ''}`).join(' · ')}`
        + (prep.images.length ? '\n첨부 이미지는 함께 보낸 그림입니다 — 지시에서 가리키는 부분(색·배치·문구·느낌)을 그대로 반영하세요.' : '')
        + (att.some((a) => a.kind === 'video') ? `\n첨부 영상은 ${step === 'design' ? '해당 장면 media 로 넣으세요(url 은 첨부 목록 참고)' : '자료화면(footage 장면) 후보입니다'}.` : '');
    }
  } catch { /* 첨부 테이블 없음(마이그레이션 전) */ }
  if (step === 'research' || step === 'plan') { try { ctx.brief = await editorialBrief(c, step); } catch { /* 편성 없음 */ } }
  prep.system = buildSystem(s, step, sop, c.content_kind, step === 'plan' ? { ...c, plan: null } : c);
  prep.prompt = USER[step](ctx);
  // v65 지금 조회수가 나오는 영상의 흐름 · 관심 키워드 (실패해도 단계는 계속)
  if (s.trend_off !== true && ['research', 'plan', 'script', 'copy'].includes(step)) {
    try {
      const tr = step === 'copy' ? c.trend : await trendFor(c, step as 'research' | 'plan' | 'script', { budgetMs: step === 'research' ? 20_000 : 70_000 });
      c.trend = tr || c.trend;
      prep.prompt += trendBlock(tr, step, c.content_kind);
    } catch (e: any) { console.warn('인기 영상 분석 건너뜀', e?.message); }
  }
  // 점수 기반 최적화 ①: 운영자가 높은 점수를 준 예시와 낮은 점수 이유를 참고로 주입
  try {
    const fs = await fewShotBlock(step, c.id, s);
    prep.prompt += fs.text;
    prep.refs = fs.ids;
  } catch { /* 예시 없음 */ }
  // v66 문구 보관함: 영상에 실제로 쓴 우리 문구 중 좋은 것 (실패해도 단계는 계속)
  if (s.phrases_off !== true && ['plan', 'script', 'design', 'copy'].includes(step)) {
    try { const b = await phrasesFor(step, c); prep.prompt += b.text; prep.phrases = b.ids; } catch (e: any) { console.warn('문구 보관함 건너뜀', e?.message); }
  }
  // 참고 대사 샘플: 고른 샘플(없으면 기본 적용 샘플)의 말투 · 리듬대로
  if (step === 'script') {
    try {
      const list = await samplesFor(c);
      if (list.length) { prep.prompt += sampleBlock(list); prep.samples = list.map((x) => x.id); }
    } catch { /* 019 마이그레이션 전 */ }
  }
  // 참고 영상 학습: "이 영상처럼 만들기" 콘텐츠면 그 영상, 아니면 학습에 켠 참고 영상들의 재현 규칙
  try {
    const rb = await referenceBlock(step, c);
    if (rb.text) { prep.prompt += rb.text; prep.refVideos = rb.ids; }
  } catch { /* 참고 영상 없음 */ }
  return prep;
}

/** 모델/에이전트가 낸 JSON을 후처리해 저장 */
async function finalize(step: StepKey, c: any, s: Settings, raw: any, prep: Prep): Promise<Gen> {
  const db = sbAdmin();
  let usage: Usage = { input: 0, output: 0 };
  if (!raw || typeof raw !== 'object') throw new Error('산출물이 JSON 객체가 아닙니다');
  let out = { ...raw };
  const notes = out._ai ?? null;
  delete out._ai;

  if (step === 'research' && c.content_kind === 'review') {
    out = finalizeReview(out, prep.cases);
    if (out.review?.case_id) { try { const k = prep.cases!.find((x) => Number(x.id) === Number(out.review.case_id)); await db.from('landing_cases').update({ used_count: Number(k?.used_count || 0) + 1 }).eq('id', out.review.case_id); } catch { /* 무시 */ } }
  }
  if (step === 'plan') {
    if (!(freeFlow(s, c.content_kind, c) && goodFlow(out.flow_order, c.content_kind))) delete out.flow_order;
    c = { ...c, plan: out }; // 기획이 고른 순서로 아래 장면을 맞춤
    out.structure = normBeats(out.structure, c.content_kind).map((x: any) => ({ ...x, screen: x.screen && c.content_kind !== 'review' ? applyCase(x.screen, prep.cases) : x.screen }));
    if (briefingLock(s)) out.structure = ensurePlanBeats(out.structure, c.research, orderOf(s, c.content_kind, c), c.content_kind).structure;
    if (s.looks_off !== true) {
      const lk = assignLooks(out.structure.map((x: any) => ({ ...(x.screen || {}), layout: NEWS_ROLE_LAYOUT[x.role] })), String(c.id));
      out.structure = out.structure.map((x: any, i: number) => ({ ...x, screen: { ...(x.screen || {}), look: lk[i].look, tone: lk[i].tone } }));
    }
  }
  if (step === 'script') {
    const plan = new Map((c.plan?.structure || []).map((x: any) => [x.id, x]));
    out.scenes = normBeats(out.scenes, c.content_kind).map((x: any) => {
      const p: any = plan.get(x.id) || {};
      let os = { ...(p.screen || {}), ...Object.fromEntries(Object.entries(x.on_screen || {}).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length))) };
      if (x.beat === 'review' || x.beat === 't_case') os = applyCase(os, prep.cases);
      if (x.beat === 't_hook' && !os.tag) os.tag = '팁';
      if (x.beat === 'n_hook' && !os.tag) os.tag = '이슈';
      if (x.beat === 'i_hook' && !os.tag) os.tag = '체크';
      if (/^i_check\d$/.test(x.beat) && !os.tag) os.tag = `CHECK ${x.beat.slice(-1)}`;
      if (/^t_tip\d$/.test(x.beat) && !os.tag) os.tag = `TIP ${x.beat.slice(-1)}`;
      if (x.beat === 'eligibility' && !os.tag) os.tag = '공고';
      if (x.beat === 'hook' && !os.tag) os.tag = '속보';
      const captions = (Array.isArray(x.captions) && x.captions.length ? x.captions : p.caption ? [p.caption] : []).slice(0, 2);
      return { ...x, role: fitRole(x.beat, p.role || x.role, os), on_screen: os, captions };
    });
    if (briefingLock(s)) {
      out.scenes = ensureScriptBeats(out.scenes, c.plan, c.research, orderOf(s, c.content_kind, c), c.content_kind).scenes
        .map((x: any) => ({ ...x, captions: (x.captions || []).filter(Boolean).slice(0, 1) })); // 뉴스 하단 자막: 장면당 1줄
    }
    out.total_chars = (out.scenes || []).reduce((n: number, x: any) => n + charsNoSpace(x.narration), 0);
  }
  if (step === 'design') {
    // 스타일 프리셋(색·폰트·굵기·자막·화면 장식)을 그대로 적용 — AI 는 장면 구성·문구·레이어만
    const lock = briefingLock(s);
    const navy = BUILTIN_STYLES.find((x) => x.key === DEFAULT_STYLE_KEY)!;
    const st: any = lock && !(c as any).style_key ? { key: navy.key, name: navy.name, style: navy.style } : prep.style || (await styleFor(c));
    const { caption_label, ticker, ...rest } = out;
    // 대본의 role·on_screen 으로 빈 레이아웃·문구를 채우고, 첨부 번호(media_id)를 실제 파일 주소로
    const byId = new Map((c.script?.scenes || []).map((x: any) => [x.id, x]));
    const assets: any[] = prep.assets || [];
    const mediaOf = (m: any, os: any) => {
      const pick = (id: any) => assets.find((a) => a.id === Number(id));
      if (m && typeof m === 'object' && m.url) return { kind: /\.(mp4|mov|webm|m4v)(\?|$)/i.test(m.url) ? 'video' : m.kind || 'image', fit: 'cover', ...m };
      const a = pick(typeof m === 'number' || /^\d+$/.test(String(m || '')) ? m : os?.media_id);
      return a ? { url: a.url, kind: a.kind, fit: 'cover', label: '자료화면' } : undefined;
    };
    out = { ...rest, scenes: (out.scenes || []).map((x: any) => {
      const sc: any = byId.get(x.id) || {};
      const os = sc.on_screen || {};
      const y: any = { ...x, layers: cleanLayers(x.layers) };
      if (!y.layout && NEWS_ROLE_LAYOUT[sc.role]) y.layout = NEWS_ROLE_LAYOUT[sc.role];
      // 9장면 틀: 장면의 화면 틀은 대사 beat 기준으로 고정 (디자인이 다른 레이아웃을 골라도 되돌림)
      if (sc.beat && beatOf(sc.beat) && NEWS_ROLE_LAYOUT[sc.role] && y.layout !== 'footage') y.layout = NEWS_ROLE_LAYOUT[sc.role];
      y.beat = sc.beat || y.beat;
      y.look = y.look || os.look; y.tone = y.tone || os.tone;
      for (const k of ['tag', 'kicker', 'headline', 'sub', 'value', 'unit', 'cta', 'source']) if (!y[k] && os[k]) y[k] = os[k];
      if ((sc.beat === 'review' || sc.beat === 't_case') && os.case_id) { y.headline = os.headline; y.sub = os.sub; y.source = ''; }
      if ((!y.emphasis || !y.emphasis.length) && Array.isArray(os.emphasis) && os.emphasis.length) y.emphasis = os.emphasis;
      if ((!y.items || !y.items.length) && Array.isArray(os.items) && os.items.length) y.items = os.items;
      const media = mediaOf(y.media, os);
      if (media) y.media = media; else delete y.media;
      if (y.layout === 'footage' && !y.media) y.layout = 'headline'; // 첨부 영상이 없으면 자료화면 대신 기사 카드
      return y;
    }) };
    if (lock) {
      // 첨부 이미지 틀 그대로: 장식 레이어 없음 · 숫자 강조 · 한도 숫자 보정
      out.scenes = out.scenes.map((y: any) => {
        const z: any = { ...y, layers: [] };
        // 첨부 기준 디자인 그대로: AI 가 넣은 요소별 위치 · 색 · 장면 배경 · 레이아웃 숨김은 버림, 자료화면은 footage 장면에서만
        delete z.els; delete z.bg; delete z.hideLayout; delete z.motion;
        if (z.layout !== 'footage') delete z.media;
        if (z.layout === 'breaking' && (!z.emphasis || !z.emphasis.length)) { const n = numToken(z.headline); if (n) z.emphasis = [n]; }
        if (z.layout === 'stat' && !/\d/.test(String(z.value || '')) && c.content_kind && c.content_kind !== 'briefing') z.layout = 'headline';
        if (z.layout === 'stat' && !/\d/.test(String(z.value || ''))) { const f = fillerScene('limit', c.research).on_screen; z.value = f.value; z.unit = z.unit || f.unit; }
        if (z.layout === 'document' && !z.tag) z.tag = '공고';
        if (z.layout === 'breaking' && !z.tag) z.tag = '속보';
        if (typeof z.headline === 'string' && !z.headline.includes('\n') && z.headline.length > 11 && ['breaking', 'headline', 'quote', 'cta'].includes(z.layout)) {
          const h = z.headline; const mid = Math.ceil(h.length / 2); let best = -1;
          for (let i = 0; i < h.length; i++) if (h[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
          if (best > 0) z.headline = `${h.slice(0, best)}\n${h.slice(best + 1)}`;
        }
        return z;
      });
    }
    out = applyStyle(out, st.style);
    out.style_key = st.key;
    if (st.style.caption.label && typeof caption_label === 'string' && caption_label.trim()) out.caption.label = caption_label.trim().slice(0, 12);
    if (out.template === 'news' && out.caption && !out.caption.label && out.caption.box === 'lower') out.caption.label = '정책자금 브리핑';
    if (lock && !(c as any).style_key) { out.caption = { ...out.caption, box: 'lower', label: '정책자금 브리핑' }; out.chrome = { ...out.chrome, ticker: false }; delete out.chrome.tickerText; }
    // 대본에 있는데 디자인이 빠뜨린 장면은 대본 화면 글로 채움 (9장면 유지)
    const have = new Set((out.scenes || []).map((x: any) => x.id));
    for (const sc of (c.script?.scenes || []) as any[]) {
      if (have.has(sc.id) || !NEWS_ROLE_LAYOUT[sc.role]) continue;
      const os = sc.on_screen || {};
      out.scenes.push({ id: sc.id, beat: sc.beat, layout: NEWS_ROLE_LAYOUT[sc.role], ...os, headline: os.headline || sc.captions?.[0] || '', layers: [] });
    }
    const pos = new Map<string, number>((c.script?.scenes || []).map((x: any, i: number) => [x.id, i] as [string, number]));
    out.scenes.sort((a: any, b: any) => (pos.get(a.id) ?? 99) - (pos.get(b.id) ?? 99));
    if (st.style.chrome.ticker && typeof ticker === 'string' && ticker.trim()) out.chrome.tickerText = ticker.trim().slice(0, 60);
    // v65 화면 구성 · 바탕: AI 가 고른 것이 내용에 맞으면 그대로, 아니면 장면마다 겹치지 않게 채움
    if (out.template === 'news' && s.looks_off !== true) out.scenes = assignLooks(out.scenes, String(c.id));
    else out.scenes = out.scenes.map(({ look: _l, tone: _t, ...y }: any) => y);
    if (c.design?.size) out.size = c.design.size; // 편집기에서 바꾼 영상 크기 유지
  }
  if (step === 'copy') {
    // 채널 카피 = 50자 이내 한 줄 + 링크 2개(✅ 내 조건 확인 = 오늘의 랜딩 · 📖 자세한 정리 = 정보글) — 공장이 조립
    // 홈페이지 연동이 있으면 자리마다 다른 짧은 추적 링크(유튜브 설명 /y · 고정 댓글 /c · 인스타 첫 댓글 /i — 인스타 본문엔 링크 없음)
    const t = siteLinks(s, c);
    const fb = (pf: 'youtube' | 'instagram') => landingLink(s, c.slug, pf);
    const L = (ch: 'yt' | 'ytc' | 'ig' | 'igc', pf: 'youtube' | 'instagram') => t ? t.to[ch] : { lp: fb(pf), post: fb(pf) };
    const one = (v: any) => String(v || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
    const cutN = (v: string, n: number) => (charLen(v) > n ? `${[...v].slice(0, n - 1).join('').replace(/[\s,·—-]+$/, '')}…` : v);
    const cut50 = (v: string) => cutN(v, 50);
    const noLink = (v: string) => String(v || '').replace(/\{LINK\}|https?:\/\/\S+|[a-z0-9-]+\.co\.kr\/\S*/gi, '').replace(/[ \t]+\n/g, '\n').trim();
    const y = out.youtube || {}, i = out.instagram || {};
    const yShort = cut50(noLink(one(y.short)) || one(noLink(y.comment)) || one(y.title).replace(/#shorts/gi, '').trim());
    const iShort = cut50(noLink(one(i.short)) || one(noLink(i.caption)) || yShort);
    // 포인트 3줄(대상 · 한도 · 접수) · 행동 유도 · 링크 이름 — AI 가 쓰고 공장이 다듬음
    const points: string[] = (Array.isArray(y.points) ? y.points : Array.isArray(i.points) ? i.points : []).map((x: any) => cutN(noLink(String(x || '').trim()), 34)).filter(Boolean).slice(0, 3);
    const info = c.content_kind === 'info';
    const rev = c.content_kind === 'review';
    const yCta = cutN(noLink(one(y.cta)), 34) || (rev ? '같은 상황이라면 내 조건부터 무료로 확인해 보세요' : info ? '체크리스트와 내 회사 해당 여부, 정보글에서 확인' : '내 매출로 얼마까지 되는지 30초면 확인됩니다');
    const iCta = cutN(noLink(one(i.cta)), 34) || (rev ? '내 조건 무료 확인은 첫 댓글 후기 글에' : info ? '체크리스트 · 내 조건 확인은 첫 댓글 정보글에' : '내 조건 확인 링크는 첫 댓글에 있어요');
    const ll = out.link_labels || {};
    const lpLabel = cutN(noLink(one(ll.lp)), 14) || '내 조건으로 한도 확인';
    const postLabel = cutN(noLink(one(ll.post)), 14) || '공고 핵심 정리';
    // 팁 · 글만: 랜딩이 없으니 정보글 하나로 (글 끝에 무료 진단 폼)
    const noLanding = (c.content_kind || 'briefing') !== 'briefing';
    const links = (k: { lp: string; post: string }) => (noLanding
      ? `📖 ${cutN(noLink(one(ll.post)), 16) || (rev ? '후기 전체 + 무료 확인' : info ? '체크리스트 + 무료 확인' : '전체 정리 + 무료 진단')} → ${k.post}`
      : [`✅ ${lpLabel} → ${k.lp}`, `📖 ${postLabel} → ${k.post}`].join('\n'));
    const tags = (Array.isArray(i.hashtags) ? i.hashtags : (String(i.caption || '').match(/#[^\s#]+/g) || [])).map((x: string) => `#${String(x).replace(/^#/, '').replace(/\s+/g, '')}`).filter((x: string) => x.length > 1).slice(0, 15);
    const yTags = (y.tags || []).slice(0, 5).map((x: string) => `#${String(x).replace(/^#/, '').replace(/\s+/g, '')}`).join(' ');
    const yd = L('yt', 'youtube'), yc = L('ytc', 'youtube'), if1 = L('igc', 'instagram');
    const ic = L('ig', 'instagram');
    out = {
      youtube: {
        ...y, short: yShort, points, cta: yCta,
        // 설명: 훅 → 포인트 3줄 → 행동 유도 + 링크 2개 → 태그
        description: [yShort, points.join('\n'), `${yCta}\n${links(yd)}`, yTags].filter(Boolean).join('\n\n'),
        // 고정 댓글: 훅 + 링크 2개 (짧게)
        comment: `${yShort}\n\n${links(yc)}`,
        link: yd.lp, links: { landing: yd.lp, post: yd.post, comment_landing: yc.lp, comment_post: yc.post },
      },
      instagram: {
        ...i, short: iShort, points, cta: iCta, hashtags: tags,
        // 인스타 본문엔 링크 없음 (눌리지도 않고 도달률만 떨어짐) → 첫 댓글에 짧은 주소 · 프로필 링크
        caption: [iShort, points.join('\n'), `👇 ${iCta}`, tags.join(' ')].filter(Boolean).join('\n\n'),
        first_comment: `${links(if1)}\n🔗 바로 가기는 프로필 링크에서`,
        link: ic.lp, links: { landing: if1.lp, post: if1.post, comment_landing: if1.lp, comment_post: if1.post }, ...(t ? { profile_link: t.profile } : {}),
      },
      link_labels: { lp: lpLabel, post: postLabel },
      // 카피 설계 기록: PMM 한 줄 + 훅 후보(8요소 점수 합 순)
      ...(out.pmm ? { pmm: String(out.pmm) } : {}),
      ...(Array.isArray(out.hook_candidates) ? { hook_candidates: out.hook_candidates.filter((h: any) => h?.text).map((h: any) => ({ ...h, total: scoreTotal(h.score) })).sort((a: any, b: any) => b.total - a.total).slice(0, 6) } : {}),
      ...(t ? { track_code: t.code } : {}),
    };
  }
  // post: {LINK} 는 그대로 둔다 — 홈페이지 정보글에서는 같은 페이지 하단 신청폼(#fundForm), 공장 /policy 페이지에서는 공장 랜딩으로 바뀜

  if (step === 'landing') {
    const slots = prep.slots || [];
    let values: Record<string, string> = { ...(out.values || out) };
    delete (values as any).cases;
    // 홈페이지 '오늘의 랜딩' 틀용 글 (슬롯과 별개)
    const site = out.site && typeof out.site === 'object' ? {
      badge: String(out.site.badge || '').slice(0, 30), headline: String(out.site.headline || '').slice(0, 90),
      sub: String(out.site.sub || '').slice(0, 160), points: (Array.isArray(out.site.points) ? out.site.points : []).map((x: any) => String(x || '').slice(0, 90)).filter(Boolean).slice(0, 5),
      // 이벤트 단계가 없으므로 신청 영역 글도 랜딩 단계에서
      cta: String(out.site.cta || '').slice(0, 20), form_title: String(out.site.form_title || '').slice(0, 24),
      steps: (Array.isArray(out.site.steps) ? out.site.steps : []).map((x: any) => String(x || '').slice(0, 60)).filter(Boolean).slice(0, 4),
      faq: (Array.isArray(out.site.faq) ? out.site.faq : []).filter((x: any) => x?.q && x?.a).slice(0, 4).map((x: any) => ({ q: String(x.q).slice(0, 80), a: String(x.a).slice(0, 240) })),
      disclaimer: String(out.site.disclaimer || '').slice(0, 160), deadline_label: String(out.site.deadline_label || '').slice(0, 40),
      sheet: cleanSheet(out.site.sheet),
    } : null;
    if (site?.sheet) {
      const sh = site.sheet;
      if (!site.badge && sh.product) site.badge = sh.product.slice(0, 30);
      if (!site.points.length && sh.benefits.length) site.points = sh.benefits;
      if (!site.faq.length && sh.objections.length) site.faq = sh.objections.slice(0, 4).map((x) => ({ q: x.q.slice(0, 80), a: x.a.slice(0, 240) }));
      if (!site.cta && sh.offer.cta) site.cta = sh.offer.cta.slice(0, 20);
      if (!site.steps.length && sh.content.how_to.length) site.steps = sh.content.how_to.slice(0, 4);
    }
    delete (values as any).site;
    // AI 가 후기 칸을 직접 썼어도 버림 — 실제 사례 원문으로만 채움
    for (const k of Object.keys(values)) if (isCaseKey(k)) delete values[k];
    let caseIds: number[] = [];
    if (prep.casePos && prep.cases?.length) {
      const positions = Object.keys(prep.casePos).map(Number).sort((a, b) => a - b);
      const byId = new Map(prep.cases.map((x) => [Number(x.id), x]));
      const picked = [...new Set(((out.cases || []) as any[]).map(Number))].filter((id) => byId.has(id));
      // 고른 게 모자라면 오늘 주제와 겹치는 사례로 채움
      const topicText = [c.topic, JSON.stringify(c.research || {}).slice(0, 3000), JSON.stringify(c.plan || {}).slice(0, 1500)].join(' ');
      for (const x of rankCases(prep.cases, topicText)) { if (picked.length >= positions.length) break; if (!picked.includes(Number(x.id))) picked.push(Number(x.id)); }
      caseIds = picked.slice(0, positions.length);
      caseIds.forEach((id, i) => Object.assign(values, caseValues(byId.get(id)!, positions[i], prep.casePos![positions[i]])));
    }
    const over = validate(slots.filter((x: any) => !isCaseKey(x.key)), values);
    if (over.length) {
      try { // 글자수 초과분만 자동 축약 (서버 제공자가 없으면 건너뛰고 규칙 검사에서 오류로 표시)
        const fix = await ask<{ values: Record<string, string> }>({
          system: '당신은 카피 편집자입니다. 의미를 유지하면서 글자수(공백 포함, \\n 제외)를 줄입니다.',
          prompt: `다음 문구를 각 최대 글자수 이하로 줄이세요.\n${over.map((o) => `- ${o.key} (최대 ${o.max}자): "${o.value}"`).join('\n')}\nJSON: { "values": { "key": "문구" } }`,
          chain: s.llm_chain, task: 'fix', meta: { contentId: c.id, step: 'landing' },
        });
        usage = add(usage, fix.usage);
        values = { ...values, ...fix.data.values };
      } catch { /* 규칙 검사에 맡김 */ }
    }
    const lvRow = { content_id: c.id, template_id: prep.tpl.id, slug: c.slug, values, warnings: validate(slots, values), case_ids: caseIds };
    const lv = await db.from('landing_variants').upsert({ ...lvRow, ...(site ? { site } : {}) }, { onConflict: 'content_id' });
    // 017 마이그레이션 전이면 site 칸 없이 저장 (홈페이지 랜딩은 이벤트 · 조사로 채움)
    if (lv.error && /site/.test(lv.error.message)) await db.from('landing_variants').upsert(lvRow, { onConflict: 'content_id' });
    if (caseIds.length) {
      for (const id of caseIds) {
        const x = prep.cases!.find((y) => Number(y.id) === id);
        await db.from('landing_cases').update({ used_count: Number(x?.used_count || 0) + 1 }).eq('id', id);
      }
    }
    return { output: site ? { ...values, site } : values, notes, usage, slots };
  }

  const patch: any = { [stepDef(step).field!]: out, error: null };
  // 정보글을 다시 만들어도 사람이 정한 홈페이지 주소는 유지
  if (step === 'post' && out && typeof out === 'object') for (const k of ['site_slug', 'site_lp_slug']) if (c.post?.[k]) patch.post = { ...patch.post, [k]: c.post[k] };
  if (step === 'research' && !c.topic) patch.topic = out.topic;
  await db.from('contents').update(patch).eq('id', c.id);
  return { output: out, notes, usage };
}

async function generate(step: StepKey, c: any, s: Settings, sop: Sop, feedback?: string | null, prefer?: string | null, attach?: number[]): Promise<Gen> {
  const t0 = Date.now();
  const prep = await prepare(step, c, s, sop, feedback, attach);
  const req = {
    system: prep.system, prompt: prep.prompt, webSearch: prep.webSearch, maxTokens: prep.maxTokens, images: prep.images,
    mcp: step === 'research' ? s.mcp_servers : undefined,
    chain: s.llm_chain, prefer: prefer || sop.provider, task: step, meta: { contentId: c.id, step },
  };
  // 점수 기반 최적화 ②: 후보 N개(SOP 의 best_of) → 운영자 채점 기준으로 점수 예측 → 최고 선택
  const n = Math.max(1, Math.min(4, Number(sop.best_of || 1)));
  const settled = await Promise.allSettled(Array.from({ length: n }, () => ask<any>(req)));
  const ok = settled.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled').map((r) => r.value);
  if (!ok.length) throw (settled[0] as PromiseRejectedResult).reason;
  let usage = ok.reduce((u: Usage, r: any) => add(u, r.usage), { input: 0, output: 0 });
  let pick = 0;
  let judge: any = null;
  if (ok.length > 1) {
    try {
      judge = await judgeCandidates(step, ok.map((r: any) => { const d = { ...r.data }; delete d._ai; return d; }), s, sop.content, { contentId: c.id, step });
      usage = add(usage, judge.usage);
      pick = judge.best;
    } catch { /* 채점 실패 → 첫 후보 */ }
  }
  const res = ok[pick];
  const gen = await finalize(step, c, s, res.data, prep);
  // v65 대사 다듬기 — 남은 시간이 넉넉할 때만 (실패하면 초안 그대로)
  if (step === 'script' && s.polish_off !== true && Date.now() - t0 < 150_000) {
    try {
      const n = (gen.output?.scenes || []).length;
      const pl = await Promise.race([polishScript(c, s, gen.output, charRange(n), feedback), new Promise<null>((ok) => setTimeout(() => ok(null), 85_000))]);
      if (pl) { gen.output = pl.out; usage = add(usage, pl.res.usage); }
    } catch (e: any) { console.warn('대사 다듬기 건너뜀', e?.message); }
  }
  if (prep.refVideos?.length) markUsed(prep.refVideos).catch(() => {});
  if (prep.samples?.length) markSamplesUsed(prep.samples).catch(() => {});
  if (prep.phrases?.length) markPhrasesUsed(prep.phrases).catch(() => {});
  const pred = judge?.scores?.find((x: any) => x.i === pick)?.score ?? null;
  return {
    ...gen, usage: add(gen.usage, usage), provider: res.provider, model: res.model, tried: res.tried,
    input: { system: prep.system, prompt: prep.prompt }, candidates: ok.length, pred_score: pred,
    judge: judge ? { best: pick, scores: judge.scores } : null, refs: prep.refs,
  };
}

// ── AI 검수 ─────────────────────────────────────────────────────────
async function review(step: StepKey, c: any, s: Settings, sop: Sop, output: any, checks: Check[]) {
  const inputs = Object.fromEntries(await Promise.all(stepDef(step).deps.map(async (d) => [d, await getOutput(d, c)])));
  if (step === 'landing') (inputs as any).available_offers = s.offers;
  // 대사 검수: 참고 샘플의 말투 · 리듬을 따랐는지도 봄
  if (step === 'script') { try { const sm = await samplesFor(c); if (sm.length) (inputs as any).reference_samples = sm.map((x) => ({ title: x.title, note: x.note, body: x.body })); } catch { /* 없음 */ } }
  const res = await ask<any>({ ...reviewPrompt(s, step, sop, inputs, output, checks, c.content_kind), maxTokens: 4000, chain: s.llm_chain, task: 'review', meta: { contentId: c.id, step } });
  if (hasError(checks)) res.data.verdict = 'revise';
  return res;
}

async function loadContent(contentId: string) {
  const { data: c, error } = await sbAdmin().from('contents').select('*').eq('id', contentId).single();
  if (error || !c) throw new Error('콘텐츠를 찾을 수 없습니다');
  return c;
}

async function slotsFor(contentId: string) {
  const { data } = await sbAdmin().from('landing_variants').select('landing_templates(html)').eq('content_id', contentId).maybeSingle();
  const html = (data as any)?.landing_templates?.html;
  return html ? parseSlots(html) : [];
}

function depsBlocked(step: StepKey, rows: Record<string, StepRow>) {
  return stepDef(step).deps.filter((d) => rows[d]?.state !== 'approved');
}

/** 규칙 검사 → 결정 방식(게이트) 적용 → 단계 행 기록 → 하위 단계 무효화 */
async function settle(step: StepKey, contentId: string, row: StepRow, s: Settings, sop: Sop, gen: Gen, t0: number, regen?: (fb: string) => Promise<Gen>, beforeSave?: () => Promise<void>) {
  let c = await loadContent(contentId);
  let usage = gen.usage;
  let checks = lint(step, gen.output, c, s, { slots: gen.slots });
  try { const nv = await noveltyChecks(step, gen.output, c); if (nv.length) checks = [...checks.filter((x) => x.level !== 'ok'), ...nv]; } catch { /* 무시 */ }
  try { const rp = await repeatChecks(step, gen.output, c); if (rp.length) checks = [...checks.filter((x) => x.level !== 'ok'), ...rp]; } catch { /* 027 마이그레이션 전 */ }
  let aiReview: any = null;
  let state: StepRow['state'] = 'review';
  let decidedBy: string | null = null;
  let extra = 0;

  if (sop.gate === 'auto') {
    // 자동 승인 단계: 규칙 오류가 있으면 오류 내용을 지시로 1회 재작업 (자동 실행이 멈추지 않게)
    if (hasError(checks) && regen) {
      try {
        gen = await regen(`규칙 검사 오류를 모두 고치세요:\n${checks.filter((x) => x.level === 'error').map((x) => `- ${x.msg}`).join('\n')}`);
        usage = add(usage, gen.usage);
        extra = 1;
        c = await loadContent(contentId);
        checks = lint(step, gen.output, c, s, { slots: gen.slots });
      } catch { /* 재작업 실패 → 사람 검수 */ }
    }
    if (!hasError(checks)) { state = 'approved'; decidedBy = 'auto'; }
  } else if (sop.gate === 'ai') {
    try {
      let rv = await review(step, c, s, sop, gen.output, checks);
      usage = add(usage, rv.usage);
      if (rv.data.verdict !== 'pass' && rv.data.feedback && regen) {
        gen = await regen(rv.data.feedback); // 미달 → AI 피드백 반영 1회 재작업 후 재검수
        usage = add(usage, gen.usage);
        extra = 1;
        c = await loadContent(contentId);
        checks = lint(step, gen.output, c, s, { slots: gen.slots });
        rv = await review(step, c, s, sop, gen.output, checks);
        usage = add(usage, rv.usage);
      }
      aiReview = rv.data;
      if (rv.data.verdict === 'pass') { state = 'approved'; decidedBy = 'ai'; }
    } catch (e: any) {
      checks = [...checks, { level: 'warn', msg: `AI 검수를 실행하지 못해 사람 검수로 넘김: ${String(e.message).slice(0, 120)}` }];
    }
  }
  if (gen.tried?.length) checks = [...checks, { level: 'warn', msg: `제공자 전환: ${gen.tried.map((t: any) => `${t.provider} 실패`).join(' → ')} → ${gen.provider} 사용` }];

  if (beforeSave) await beforeSave();
  // 홈페이지 게시 관문: 자동·AI 승인이어도 정보글은 홈페이지 「정책자금 정보」에 실제로 올라가야 승인 (산출물은 generate 에서 이미 저장됨)
  if (state === 'approved' && (step === 'post' || step === 'landing')) {
    const gt = await gateStep(step, contentId, s).catch((e: any) => ({ ok: false, msg: `홈페이지 게시 확인 실패: ${e.message}`, warnings: [] as string[] }));
    if (!gt.ok) { state = 'review'; decidedBy = null; checks = [...checks, { level: 'error', msg: gt.msg }]; }
    else if (gt.msg) checks = [...checks, { level: 'ok', msg: gt.msg }];
    for (const w of gt.warnings) checks = [...checks, { level: 'warn', msg: w }];
  } // 중지·시간 초과됐으면 저장하지 않음
  const t = now();
  await setStep(contentId, step, {
    state, decided_by: decidedBy, decided_at: decidedBy ? t : null,
    decision_note: decidedBy === 'ai' ? aiReview?.summary ?? null : null,
    ai_notes: gen.judge ? { ...(gen.notes || {}), judge: gen.judge } : gen.notes, ai_review: aiReview, checks, feedback: null, finished_at: t, ai_output: gen.output ?? null,
    provider: gen.provider ?? null, model: gen.model ?? null, effort: gen.model?.split(' · ')[1] ?? null,
    cost_usd: await stepCost(contentId, step),
    ai_input: gen.input ?? null, sop_hash: sopHash(sop.content), freedom: sop.freedom, candidates: gen.candidates ?? 1, refs: gen.refs ?? null,
    pred_score: gen.pred_score ?? (aiReview?.score != null ? Math.round((Number(aiReview.score) / 20) * 10) / 10 : null),
    attempts: row.attempts + 1 + extra,
    work_ms: Number(row.work_ms) + (Date.now() - t0),
    input_tokens: Number(row.input_tokens) + usage.input,
    output_tokens: Number(row.output_tokens) + usage.output,
  });
  await markStale(contentId, step);
  await syncCurrent(contentId);
  await log(contentId, step, 'done', `${gen.provider || '-'} · ${state === 'approved' ? `승인(${decidedBy})` : '검수 대기'}`);
  await notify(state === 'approved' ? 'step_done' : 'step_review', { contentId, step });
  await exportNow(() => exportRun(contentId, step));
  return { step, state, decided_by: decidedBy, provider: gen.provider, model: gen.model, checks, ai_review: aiReview };
}

// ── 단계 실행 (서버 LLM 체인) ───────────────────────────────────────
export async function runStep(step: StepKey, contentId: string, opts: { feedback?: string; force?: boolean; provider?: string; attachments?: number[] } = {}) {
  const def = stepDef(step);
  if (!def || def.kind !== 'ai') throw new Error(`'${step}' 는 AI 단계가 아닙니다 (렌더·업로드는 워커가 실행)`);
  const c = await loadContent(contentId);
  const rows = await ensureSteps(contentId);
  const blocked = depsBlocked(step, rows);
  if (blocked.length && !opts.force) throw new Error(`상위 단계 승인이 필요합니다: ${blocked.map((d) => stepDef(d).label).join(', ')}`);

  const [s, sop] = await Promise.all([getSettings(), getSop(step)]);
  const row = rows[step];
  const feedback = opts.feedback || row.feedback || null;
  const t0 = Date.now();
  const startedAt = now();
  await setStep(contentId, step, { state: 'running', started_at: startedAt, attempts: row.attempts + 1, ai_review: null });
  await log(contentId, step, 'running', feedback ? `피드백 반영: ${feedback.slice(0, 80)}` : undefined);
  // 감시: [중지]를 누르거나 제한 시간이 지나면 기다리지 않고 바로 멈춤 (늦게 온 결과는 버림)
  const limit = limitsOf(s).step_timeout_sec;
  const w = watchStep(contentId, step, startedAt, limit);
  const race = <T,>(p: Promise<T>) => Promise.race([p, w.promise]) as Promise<T>;

  try {
    const gen = await race(generate(step, c, s, sop, feedback, opts.provider, opts.attachments));
    const res = await race(settle(step, contentId, row, s, sop, gen, t0,
      async (fb) => race(generate(step, await loadContent(contentId), s, sop, fb, opts.provider)), w.check));
    // SOP 사용 기록: 이 결과물에 어떤 SOP 버전이 쓰였는지 (SOP 화면 → 버전별 사용 이력)
    await recordSopUse(step, sop, contentId, { outcome: res.state, decided_by: res.decided_by, provider: res.provider, model: res.model, feedback: !!feedback, attempt: row.attempts + 1 });
    return res;
  } catch (e: any) {
    if (e instanceof StopError) {
      const ms = Date.now() - t0;
      if (e.kind === 'timeout') {
        // 시간 초과: 이 실행이 아직 '작업 중'일 때만 실패로 (그사이 [중지]됐으면 그대로)
        await sbAdmin().from('steps').update({ state: 'failed', finished_at: now(), work_ms: Number(row.work_ms) + ms })
          .eq('content_id', contentId).eq('step', step).eq('state', 'running').eq('started_at', startedAt);
        await sbAdmin().from('contents').update({ error: `[${step}] ${e.message}` }).eq('id', contentId);
        await log(contentId, step, 'timeout', e.message);
        await notify('step_failed', { contentId, step, message: e.message });
      }
      await recordSopUse(step, sop, contentId, { outcome: e.kind === 'timeout' ? 'failed' : 'stopped', feedback: !!feedback, attempt: row.attempts + 1 });
      return { step, state: 'failed', stopped: e.kind, message: e.message };
    }
    // 이미 중지된 실행이면 실패 기록으로 덮어쓰지 않음
    try { await w.check(); } catch (x: any) { if (x?.kind === 'user') return { step, state: 'failed', stopped: 'user', message: '사용자가 중지함' }; }
    await setStep(contentId, step, { state: 'failed', finished_at: now(), work_ms: Number(row.work_ms) + (Date.now() - t0) });
    await sbAdmin().from('contents').update({ error: `[${step}] ${e.message}` }).eq('id', contentId);
    await log(contentId, step, 'failed', e.message);
    await notify('step_failed', { contentId, step, message: e.message });
    await recordSopUse(step, sop, contentId, { outcome: 'failed', provider: opts.provider || null, feedback: !!feedback, attempt: row.attempts + 1 });
    await exportNow(() => exportRun(contentId, step, e.message));
    throw e;
  } finally {
    w.done();
  }
}

// ── 에이전트 직접 작업: Codex·Claude Code·오픈소스 에이전트가 스스로 산출물을 만든다 ──
/** 지시문(시스템+작업+출력 형식)을 내려준다. 서버 API 키 없이도 단계 진행 가능 */
export async function stepBrief(step: StepKey, contentId: string, feedback?: string) {
  if (stepDef(step)?.kind !== 'ai') throw new Error('AI 단계만 가능합니다');
  const c = await loadContent(contentId);
  const rows = await ensureSteps(contentId);
  const blocked = depsBlocked(step, rows);
  if (blocked.length) throw new Error(`상위 단계 승인이 필요합니다: ${blocked.map((d) => stepDef(d).label).join(', ')}`);
  const [s, sop] = await Promise.all([getSettings(), getSop(step)]);
  const prep = await prepare(step, c, s, sop, feedback || rows[step].feedback || null);
  return {
    step, content_id: contentId, needs_web_search: prep.webSearch, freedom: sop.freedom, gate: sop.gate,
    system: prep.system, task: prep.prompt,
    how_to_submit: '위 system 과 task 를 따라 JSON 하나를 만든 뒤 step_submit(content_id, step, output, agent) 으로 제출. 제출하면 규칙 검사와 결정 방식이 적용됩니다.' +
      (prep.webSearch ? ' 조사 단계는 반드시 실제 웹 검색으로 확인한 공식 출처 URL만 facts 에 넣으세요.' : ''),
  };
}

/** 에이전트가 만든 산출물 제출 → 후처리·규칙 검사·게이트 적용 */
export type AgentUsage = { model?: string; platform?: string; effort?: string; input_tokens?: number; output_tokens?: number; cache_read_tokens?: number; searches?: number };
export async function stepSubmit(step: StepKey, contentId: string, output: any, agent = 'agent', usage?: AgentUsage | null) {
  if (stepDef(step)?.kind !== 'ai') throw new Error('AI 단계만 가능합니다');
  const c = await loadContent(contentId);
  const rows = await ensureSteps(contentId);
  const blocked = depsBlocked(step, rows);
  if (blocked.length) throw new Error(`상위 단계 승인이 필요합니다: ${blocked.map((d) => stepDef(d).label).join(', ')}`);
  const [s, sop] = await Promise.all([getSettings(), getSop(step)]);
  const row = rows[step];
  const t0 = Date.now();
  const prep = await prepare(step, c, s, sop, null);
  const gen = await finalize(step, c, s, output, prep);
  // 외부 에이전트도 사용 기록부에 남김. 플랫폼·모델·토큰을 알려 주면 비용까지 계산 (구독 요금제로 돌렸으면 0)
  const name = String(agent).slice(0, 30);
  const plat = ['anthropic', 'openai', 'oss'].includes(String(usage?.platform)) ? String(usage!.platform) : 'agent';
  await logUsage([{
    kind: 'llm', platform: plat, model: usage?.model || name, effort: usage?.effort || null, ms: null,
    input_tokens: Number(usage?.input_tokens || 0), output_tokens: Number(usage?.output_tokens || 0),
    cache_read_tokens: Number(usage?.cache_read_tokens || 0), searches: Number(usage?.searches || 0),
  }], { contentId, step, task: step, by: `agent:${name}` });
  return settle(step, contentId, row, s, sop, { ...gen, provider: `agent:${name}`, model: usage?.model ? `${usage.model}${usage.effort ? ' · ' + usage.effort : ''}` : undefined, input: { system: prep.system, prompt: prep.prompt }, refs: prep.refs }, t0);
}

// ── 결정: 사람 승인/반려 ────────────────────────────────────────────
export async function decide(step: StepKey, contentId: string, decision: 'approve' | 'reject', note = '', by: 'human' | 'ai' = 'human') {
  const rows = await ensureSteps(contentId);
  const row = rows[step];
  if (!row) throw new Error('알 수 없는 단계');
  if (!['review', 'stale', 'rejected', 'approved'].includes(row.state)) throw new Error(`현재 상태(${row.state})에서는 결정할 수 없습니다`);
  const t = now();
  const wait = row.finished_at && row.state === 'review' ? Math.max(0, Date.now() - new Date(row.finished_at).getTime()) : 0;
  if (decision === 'approve') {
    if (step === 'landing' || stepDef(step).kind === 'ai') {
      const c = await loadContent(contentId);
      if ((await getOutput(step, c)) == null) throw new Error('산출물이 없습니다');
    }
    // 홈페이지 게시 관문 — 정보글은 게시 성공해야 승인 (실패하면 승인 안 됨 · 이유와 고칠 곳을 돌려줌)
    const gt = await gateStep(step, contentId);
    if (!gt.ok) throw new Error(gt.msg);
    if (gt.msg || gt.warnings.length) {
      const prev = Array.isArray(row.checks) ? (row.checks as any[]).filter((x) => !/^홈페이지 /.test(String(x?.msg || ''))) : [];
      await setStep(contentId, step, { checks: [...prev, ...(gt.msg ? [{ level: 'ok', msg: gt.msg }] : []), ...gt.warnings.map((w) => ({ level: 'warn', msg: w }))] as any });
    }
    await setStep(contentId, step, { state: 'approved', decided_by: by, decided_at: t, decision_note: note || null, wait_ms: Number(row.wait_ms) + wait });
  } else {
    await setStep(contentId, step, { state: 'rejected', decided_by: by, decided_at: t, decision_note: note || null, feedback: note || null, wait_ms: Number(row.wait_ms) + wait });
  }
  await log(contentId, step, decision === 'approve' ? 'approved' : 'rejected', `${by}${note ? ': ' + note.slice(0, 100) : ''}`);
  await syncCurrent(contentId);
  // 사람이 고친 뒤 승인 → AI 원본과 최종본의 차이를 학습 재료(수정 예)로 자동 저장
  let learned = false;
  if (decision === 'approve' && by === 'human' && stepDef(step).kind === 'ai') {
    learned = await recordEditExemplar(step, contentId, row.ai_output, note).catch(() => false);
  }
  await exportNow(() => exportRun(contentId, step));
  const lc = learned ? await learnCounts(step).catch(() => null) : null;
  return { step, state: decision === 'approve' ? 'approved' : 'rejected', learned_edit: learned, should_propose: !!lc?.should_propose };
}

// ── 결정: AI 에게 판단 맡기기 ───────────────────────────────────────
export async function aiDecide(step: StepKey, contentId: string, apply = false) {
  if (stepDef(step).kind !== 'ai') throw new Error('영상 검수는 사람이 확인해야 합니다');
  const c = await loadContent(contentId);
  const rows = await ensureSteps(contentId);
  const [s, sop] = await Promise.all([getSettings(), getSop(step)]);
  const output = await getOutput(step, c);
  if (output == null) throw new Error('산출물이 없습니다');
  const checks = lint(step, output, c, s, { slots: step === 'landing' ? await slotsFor(contentId) : undefined });
  const rv = await review(step, c, s, sop, output, checks);
  const row = rows[step];
  await setStep(contentId, step, {
    ai_review: rv.data, checks,
    input_tokens: Number(row.input_tokens) + rv.usage.input, output_tokens: Number(row.output_tokens) + rv.usage.output,
    cost_usd: await stepCost(contentId, step),
  });
  if (rv.data.verdict === 'pass') {
    await decide(step, contentId, 'approve', rv.data.summary || 'AI 검수 통과', 'ai');
    return { step, state: 'approved', ai_review: rv.data };
  }
  if (apply && rv.data.feedback) return runStep(step, contentId, { feedback: rv.data.feedback, force: true });
  return { step, state: row.state, ai_review: rv.data };
}

// ── 사람이 산출물을 직접 고친 뒤 호출 ────────────────────────────────
export async function onEdited(step: StepKey, contentId: string) {
  const rows = await ensureSteps(contentId);
  const c = await loadContent(contentId);
  const s = await getSettings();
  const output = await getOutput(step, c);
  const checks = lint(step, output, c, s, { slots: step === 'landing' ? await slotsFor(contentId) : undefined });
  const row = rows[step];
  await setStep(contentId, step, {
    checks,
    ...(row.state === 'approved' || row.state === 'stale' || row.state === 'pending' || row.state === 'failed'
      ? { state: 'review', decided_by: null, decided_at: null, finished_at: now() }
      : {}),
  });
  await markStale(contentId, step);
  await syncCurrent(contentId);
  await log(contentId, step, 'edited', '사람이 직접 수정');
}

// ── 다음 단계 1개 진행 (원클릭·워커·MCP 공용) ───────────────────────
export async function advance(contentId: string) {
  const rows = await ensureSteps(contentId);
  for (const d of STEP_DEFS) {
    const st = rows[d.key].state;
    if (st === 'approved') continue;
    if (st === 'review') return { step: d.key, action: 'wait_review' as const, message: `'${d.label}' 검수 대기 중` };
    if (st === 'running') return { step: d.key, action: 'running' as const, message: `'${d.label}' 작업 중` };
    if (d.kind === 'worker') return { step: d.key, action: 'worker' as const, message: `'${d.label}' 는 워커가 실행합니다` };
    const r = await runStep(d.key, contentId);
    return { step: d.key, action: r.state === 'approved' ? ('continue' as const) : ('wait_review' as const), state: r.state, message: `'${d.label}' ${r.state === 'approved' ? '승인' : '검수 대기'}` };
  }
  return { step: null, action: 'done' as const, message: '모든 단계 완료' };
}

export async function requireApproved(contentId: string, step: StepKey) {
  const rows = await ensureSteps(contentId);
  const blocked = stepDef(step).deps.filter((d) => rows[d]?.state !== 'approved');
  if (blocked.length) throw new Error(`승인이 필요한 단계: ${blocked.map((d) => stepDef(d).label).join(', ')}`);
}
