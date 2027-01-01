import { trendFor } from '@/lib/trends';
import { listPhrases } from '@/lib/phrases';
import { NextRequest, NextResponse } from 'next/server';
import { advance, aiDecide, decide, ensureSteps, getOutput, getSettings, newSlug, onEdited, requireApproved, runStep, stepBrief, stepSubmit } from '@/lib/pipeline';
import { providersStatus, resolveChain } from '@/lib/llm';
import { applyProposal, consolidateSop, learnCounts, learningSummary, markExemplar, proposeSop, rateOutput, rejectProposal, revertProposal } from '@/lib/learn';
import { exportStatus, flushExports, rebuildDatasets } from '@/lib/export';
import { tagsFor } from '@/lib/tags';
import { activePlan, buildPlan, claimSlot, moveSlot, updateSlot } from '@/lib/editorial';
import { analyzeChannels, channelInsights } from '@/lib/channels';
import { board, metrics } from '@/lib/ops';
import { getSop, listSops, saveSop } from '@/lib/sop';
import { dispatch } from '@/lib/github';
import { sbAdmin } from '@/lib/supabase/server';
import { hydrateEnv } from '@/lib/secrets';
import { siteSync, syncLeads } from '@/lib/tpf-site';
import { buildPerformance } from '@/lib/performance';
import { checkProgram, checkPrograms } from '@/lib/program-watch';
import { listSamples, saveSample } from '@/lib/script-samples';
import { AI_STEPS, STEP_DEFS, STEP_KEYS, stepDef, type StepKey } from '@/lib/steps';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/**
 * MCP 서버 (Streamable HTTP, stateless JSON) — Claude / Claude Code 에서 공장을 직접 조작
 *   claude mcp add --transport http tpf https://사이트/api/mcp --header "Authorization: Bearer $MCP_TOKEN"
 */
const str = { type: 'string' } as const;
const stepEnum = { type: 'string', enum: STEP_KEYS, description: STEP_DEFS.map((d) => `${d.key}=${d.label}`).join(', ') };
const obj = (properties: Record<string, any>, required: string[] = []) => ({ type: 'object', properties, required });

const TOOLS: { name: string; description: string; inputSchema: any; run: (a: any) => Promise<any> }[] = [
  { name: 'factory_board', description: '현황판: 최근 콘텐츠와 단계별 상태(pending/running/review/approved/rejected/stale/failed)', inputSchema: obj({}), run: async () => (await board(30)).map((c: any) => ({ id: c.id, slug: c.slug, topic: c.topic, current_step: c.current_step, steps: Object.fromEntries(Object.entries(c.steps).map(([k, v]: any) => [k, v.state])) })) },
  { name: 'factory_metrics', description: '작업 효율 지표: 단계별 작업·대기 시간, 재작업률, AI 결정 비율, 토큰 비용, 조회→신청 전환', inputSchema: obj({ days: { type: 'number' } }), run: (a) => metrics(a.days || 30) },
  { name: 'content_create', description: '새 숏폼 콘텐츠 생성. topic 을 비우면 조사 단계에서 AI가 주제를 고름', inputSchema: obj({ topic: str }), run: async (a) => {
    const { data, error } = await sbAdmin().from('contents').insert({ slug: newSlug(), topic: a.topic || null, status: 'working', current_step: 'research' }).select('id, slug').single();
    if (error) throw new Error(error.message);
    await ensureSteps(data.id);
    const editorial = await claimSlot(data.id).catch((e: any) => ({ error: e.message }));
    return { ...data, editorial };
  } },
  { name: 'content_get', description: '콘텐츠의 단계 상태·AI 의견·검수 결과와 산출물 조회. step 을 주면 그 단계 산출물 전문', inputSchema: obj({ content_id: str, step: stepEnum }, ['content_id']), run: async (a) => {
    const { data: c } = await sbAdmin().from('contents').select('*').eq('id', a.content_id).single();
    if (!c) throw new Error('콘텐츠 없음');
    const steps = await ensureSteps(a.content_id);
    if (a.step) return { step: steps[a.step as StepKey], output: await getOutput(a.step, c) };
    return { id: c.id, slug: c.slug, topic: c.topic, current_step: c.current_step, video_url: c.video_url, youtube_id: c.youtube_id, instagram_id: c.instagram_id, error: c.error,
      steps: Object.fromEntries(STEP_KEYS.map((k) => [k, { state: steps[k].state, attempts: steps[k].attempts, decided_by: steps[k].decided_by, checks: steps[k].checks, ai_opinion: steps[k].ai_notes?.opinion, ai_review: steps[k].ai_review?.summary }])) };
  } },
  { name: 'step_run', description: 'AI 단계 실행(조사~정보글). feedback 을 주면 이전 산출물을 그 지시대로 고쳐 재생성. 상위 단계 승인이 필요', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, feedback: str, provider: { type: 'string', enum: ['auto', 'claude', 'openai', 'oss'], description: '제공자 지정(실패 시 설정의 전환 순서로 넘어감)' } }, ['content_id', 'step']), run: (a) => runStep(a.step, a.content_id, { feedback: a.feedback, provider: a.provider }) },
  { name: 'step_brief', description: '에이전트 직접 작업 ①: 이 단계의 지시문(system + task + 출력 JSON 형식)을 받는다. 서버 AI 제공자가 없거나, 지금 대화 중인 에이전트(Codex·Claude Code·오픈소스)가 직접 산출물을 만들 때 사용', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, feedback: str }, ['content_id', 'step']), run: (a) => stepBrief(a.step, a.content_id, a.feedback) },
  { name: 'step_submit', description: '에이전트 직접 작업 ②: step_brief 지시대로 만든 JSON 산출물을 제출. 규칙 검사와 결정 방식(사람/AI/자동)이 적용됨. agent 에 자기 이름(codex, claude-code, opencode 등)', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, output: { type: 'object' }, agent: str, usage: { type: 'object', description: '선택: 사용량 기록용 { model, platform(anthropic|openai|oss), effort, input_tokens, output_tokens, searches }' } }, ['content_id', 'step', 'output']), run: (a) => stepSubmit(a.step, a.content_id, a.output, a.agent, a.usage) },
  { name: 'trend_get', description: '이 콘텐츠 주제의 유튜브 인기 쇼츠 · 흐름 분석 · 관심 키워드. refresh=true 면 새로 찾아 분석(1~3분)', inputSchema: obj({ content_id: str, refresh: { type: 'boolean' } }, ['content_id']), run: async (a) => {
    const { data: c } = await sbAdmin().from('contents').select('*').eq('id', a.content_id).single();
    if (!c) throw new Error('콘텐츠 없음');
    return a.refresh || !c.trend ? trendFor(c, c.research ? 'plan' : 'research', { force: true, studies: 5, budgetMs: 200_000 }) : c.trend;
  } },
  { name: 'phrases_get', description: '문구 보관함: 영상에 실제로 쓴 최종 문구(좋은 순). kind=briefing|tip|issue|info|review|ad, slot=hook(첫 문장)|narration|caption|headline|title|short|points|cta|flow, only=pinned|edited. 말투 · 길이만 참고하고 숫자 · 조건은 이번 조사만 쓸 것', inputSchema: obj({ kind: str, slot: str, q: str, only: str, limit: { type: 'number' } }), run: async (a) => { const r = await listPhrases({ kind: a.kind, slot: a.slot, q: a.q, only: a.only, size: a.limit || 30 }); return { total: r.total, items: r.items.map((p) => ({ kind: p.kind, slot: p.slot, beat: p.beat, text: p.text, before: p.before_text, score: p.score, db: p.leads, pinned: p.pinned, topic: p.topic })) }; } },
  { name: 'providers_status', description: '서버 AI 제공자(claude/openai/oss) 준비 상태와 전환 순서', inputSchema: obj({}), run: async () => { const s = await getSettings().catch(() => ({ llm_chain: undefined } as any)); return { ...providersStatus(), effective_chain: resolveChain(s.llm_chain) }; } },
  { name: 'step_decide', description: '단계 산출물 승인/반려. 반려 note 는 다음 재생성의 피드백으로 쓰임', inputSchema: obj({ content_id: str, step: stepEnum, decision: { type: 'string', enum: ['approve', 'reject'] }, note: str }, ['content_id', 'step', 'decision']), run: (a) => decide(a.step, a.content_id, a.decision, a.note || '', 'human') },
  { name: 'step_ai_decide', description: 'AI 검수자에게 판단을 맡김: SOP 체크리스트로 채점해 통과면 승인. apply=true 면 미달 시 피드백 반영 재생성', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, apply: { type: 'boolean' } }, ['content_id', 'step']), run: (a) => aiDecide(a.step, a.content_id, !!a.apply) },
  { name: 'step_update_output', description: '단계 산출물을 직접 교체(JSON). 해당 단계는 검수 대기, 하위 단계는 재작업 필요가 됨', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, output: { type: 'object' } }, ['content_id', 'step', 'output']), run: async (a) => {
    const db = sbAdmin();
    if (a.step === 'landing') await db.from('landing_variants').update({ values: a.output }).eq('content_id', a.content_id);
    else await db.from('contents').update({ [stepDef(a.step).field!]: a.output }).eq('id', a.content_id);
    await onEdited(a.step, a.content_id);
    return { ok: true };
  } },
  { name: 'pipeline_advance', description: '다음 단계 1개 진행. action 이 continue 면 다시 호출, wait_review 면 결정 필요, worker 면 render_request/publish_request', inputSchema: obj({ content_id: str }, ['content_id']), run: (a) => advance(a.content_id) },
  { name: 'sop_list', description: '단계별 SOP 요약(자유도·결정 방식)', inputSchema: obj({}), run: async () => (await listSops()).map((s) => ({ step: s.step, freedom: s.freedom, gate: s.gate, chars: s.content.length, is_default: !!s.isDefault })) },
  { name: 'sop_get', description: '단계 SOP(md) 전문', inputSchema: obj({ step: stepEnum }, ['step']), run: (a) => getSop(a.step) },
  { name: 'sop_update', description: 'SOP 수정: content(md 전문), freedom(0~3), gate(manual|ai|auto). 다음 실행부터 반영, 이력 저장', inputSchema: obj({ step: stepEnum, content: str, freedom: { type: 'number' }, gate: { type: 'string', enum: ['manual', 'ai', 'auto'] }, provider: { type: 'string', enum: ['auto', 'claude', 'openai', 'oss'] }, note: str }, ['step']), run: (a) => saveSop(a.step, { content: a.content, freedom: a.freedom, gate: a.gate, provider: a.provider }, a.note || 'MCP') },
  { name: 'output_rate', description: '산출물 평가: 1~5점 + 태그 + 이유. 같은 산출물이면 갱신. GitHub(등급 폴더)·구글 시트에 저장되고, 고득점은 다음 생성의 참고 예시·SOP 학습 근거가 된다. 태그 후보는 rating_tags', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, score: { type: 'number', minimum: 1, maximum: 5 }, tags: { type: 'array', items: str }, note: str }, ['content_id', 'step', 'score']), run: (a) => rateOutput(a.step, a.content_id, { score: a.score, tags: a.tags, note: a.note, source: 'mcp' }) },
  { name: 'rating_tags', description: '단계별 평가 태그 후보 (좋은 점 pos / 아쉬운 점 neg)', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS } }, ['step']), run: async (a) => tagsFor(a.step) },
  { name: 'learning_notes', description: '단계의 지금까지의 학습 노트(md): 점수 현황·SOP 버전별 평균·점수를 올린/내린 조건·반영/거절 이력·높은/낮은 점수 이유', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS } }, ['step']), run: async (a) => (await learningSummary(a.step)).md },
  { name: 'sop_consolidate', description: '지금까지의 학습 전체로 SOP 를 다시 정리한 재정리안 생성 (구조·금지 항목 보존, 자동 반영 없음 → sop_proposal_decide 로 반영). 30~90초', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS }, instruction: str, force: { type: 'boolean' } }, ['step']), run: (a) => consolidateSop(a.step, { instruction: a.instruction, force: !!a.force }) },
  { name: 'data_export', description: 'GitHub·구글 시트 내보내기: status(대기·실패 현황) | flush(대기분 지금 보내기) | rebuild(학습 데이터셋·색인·학습 노트 재생성)', inputSchema: obj({ action: { type: 'string', enum: ['status', 'flush', 'rebuild'] } }, ['action']), run: async (a) => a.action === 'flush' ? flushExports({ limit: 200 }) : a.action === 'rebuild' ? (await rebuildDatasets()).summary : exportStatus() },
  { name: 'exemplar_mark', description: '(이전 방식) good=4점 / bad=2점 평가. 가능하면 output_rate 사용', inputSchema: obj({ content_id: str, step: { type: 'string', enum: AI_STEPS }, kind: { type: 'string', enum: ['good', 'bad'] }, note: str }, ['content_id', 'step', 'kind']), run: (a) => markExemplar(a.step, a.content_id, a.kind, a.note || '', 'mcp') },
  { name: 'sop_learn_status', description: '단계별 학습 재료 개수(좋은 예·수정 예·아쉬운 예)·대기 제안·제안 가능 여부', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS } }), run: async (a) => a.step ? learnCounts(a.step) : Object.fromEntries(await Promise.all(AI_STEPS.map(async (k) => [k, await learnCounts(k)]))) },
  { name: 'sop_learn_propose', description: '좋은 결과물을 분석해 기존 SOP 대비 추가/수정/삭제 제안 생성 (learn_mode=auto 면 안전한 변경 자동 반영). 20~60초', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS }, force: { type: 'boolean' } }, ['step']), run: (a) => proposeSop(a.step, { force: !!a.force }) },
  { name: 'sop_proposals', description: 'SOP 학습 제안 목록 (변경 번호·op·section·target·text·reason·근거)', inputSchema: obj({ step: { type: 'string', enum: AI_STEPS }, status: { type: 'string', enum: ['pending', 'applied', 'rejected', 'superseded'] } }), run: async (a) => {
    let q = sbAdmin().from('sop_proposals').select('id, step, kind, status, summary, changes, patterns, changelog, proposed_content, exemplar_ids, stats, created_at, decided_by').order('created_at', { ascending: false }).limit(20);
    if (a.step) q = q.eq('step', a.step);
    if (a.status) q = q.eq('status', a.status);
    return (await q).data || [];
  } },
  { name: 'sop_proposal_decide', description: 'SOP 제안 처리. apply: 보완 제안은 selected(변경 번호, 0부터)·edits({번호: 새 문구}), 재정리안은 content(다듬은 md, 선택)·force / reject / revert(반영 되돌리기). 운영자가 결정했을 때만 호출', inputSchema: obj({ id: { type: 'number' }, decision: { type: 'string', enum: ['apply', 'reject', 'revert'] }, selected: { type: 'array', items: { type: 'number' } }, edits: { type: 'object' }, content: str, force: { type: 'boolean' }, note: str }, ['id', 'decision']), run: (a) =>
    a.decision === 'apply' ? applyProposal(a.id, { selected: a.selected, edits: a.edits, content: a.content, force: !!a.force, note: a.note, by: 'human' }) : a.decision === 'reject' ? rejectProposal(a.id, a.note) : revertProposal(a.id) },
  { name: 'channel_insights', description: '내 유튜브·인스타 영상 성과(DB=홈페이지 신청 수가 최종 점수의 최대 비중): 형태별(주제 분류·각도·훅·구성·대상) 평균 최종 점수·마지막 사용일, 상위/하위 영상, 시청자 요청(댓글), 최근 흐름', inputSchema: obj({}), run: async () => { const i = await channelInsights(); return { ...i, posts: i.posts.slice(0, 20).map((p: any) => ({ platform: p.platform, title: p.title, published_at: p.published_at, metrics: p.metrics, db: p.leads ?? null, score: p.perf_score, maturity: p.perf?.maturity, attrs: p.attrs, comments: p.comment_analysis?.summary })) }; } },
  { name: 'performance_overview', description: '업로드된 숏폼별 성과 한눈에: DB(홈페이지 신청 · 채널별) · 조회 · 좋아요 · 댓글 · 공유 · 구독 · 점수 · 링크. DB 많은 순', inputSchema: obj({ days: { type: 'number' } }), run: async (a) => { const p = await buildPerformance({ days: a.days || 90 }); return { totals: p.totals, rows: p.rows.sort((x, y) => (y.db.total ?? -1) - (x.db.total ?? -1)).slice(0, 40).map((r) => ({ title: r.title, code: r.code, published_at: r.published_at, db: r.db, total: r.total, score: r.score, db_per_1k: r.db_per_1k, links: { youtube: r.links.youtube, instagram: r.links.instagram, post: r.links.post } })) }; } },
  { name: 'program_check', description: '다룬 정책자금 공고의 일정 · 내용 변경(마감 연장 · 조기 마감 · 정정)을 웹검색으로 다시 확인. content_id 없으면 진행 중 공고 3개. 변경이 근거 링크와 함께 확인되면 결정 대기로 올림(반영은 사람이 관리자 [공고 변경 확인]에서)', inputSchema: obj({ content_id: str }), run: (a) => a.content_id ? checkProgram(a.content_id, 'agent') : checkPrograms({ limit: 3, by: 'agent' }) },
  { name: 'script_samples', description: '참고 대사 샘플 목록 (03 대사가 따라 쓰는 말투 · 리듬 기준). 기본 적용 샘플은 모든 콘텐츠에 자동으로 쓰임', inputSchema: obj({}), run: async () => (await listSamples()).map((x) => ({ id: x.id, title: x.title, tags: x.tags, is_default: x.is_default, note: x.note, body: x.body, used_count: x.used_count })) },
  { name: 'script_sample_save', description: '참고 대사 샘플 저장 (운영자가 요청했을 때만). 대사는 한 줄 = 한 장면', inputSchema: obj({ title: str, body: str, note: str, tags: { type: 'array', items: str }, is_default: { type: 'boolean' } }, ['title', 'body']), run: (a) => saveSample(a, 'agent') },
  { name: 'site_leads', description: '오늘의 정책자금 홈페이지에서 숏폼 코드별 신청(DB) 수(채널별: 유튜브·인스타·검색·정보글)를 받아와 콘텐츠에 저장. 반환: 코드별 DB 수 상위', inputSchema: obj({}), run: async () => { const r = await syncLeads(); return { ok: r.ok, updated: r.updated, warning: (r as any).warning, top: [...r.map.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 15).map(([code, v]) => ({ code, ...v })) }; } },
  { name: 'site_sync', description: '업로드된 숏폼을 홈페이지에 등록: 정보글 발행(force=true 면 관리자 수정분을 덮어씀) + 추적 코드 목적지 등록. 운영자가 요청했을 때만', inputSchema: obj({ content_id: str, force: { type: 'boolean' } }, ['content_id']), run: (a) => siteSync(a.content_id, { force: !!a.force }) },
  { name: 'channels_sync', description: '채널 수집을 워커에 요청 (유튜브·인스타 지표·댓글 → 분석·점수 → 편성 갱신). 2~5분', inputSchema: obj({}), run: async () => { await dispatch('channels', {}); return { ok: true }; } },
  { name: 'channels_analyze', description: '이미 수집된 영상으로 댓글 분석·형태 분류·최종 점수·성과 학습만 다시 실행', inputSchema: obj({ reanalyze: { type: 'boolean' } }), run: (a) => analyzeChannels({ reanalyze: !!a.reanalyze }) },
  { name: 'editorial_plan', description: '편성표 조회(build=false) 또는 다시 편성(build=true, 배정·고정 슬롯 유지). 슬롯: 날짜·주제 분류·각도·훅·구성·대상·제목 아이디어·이유·흐름·실험 여부', inputSchema: obj({ build: { type: 'boolean' } }), run: async (a) => (a.build ? (await buildPlan({ force: true })).plan : activePlan()) },
  { name: 'editorial_update_slot', description: '편성 슬롯 수정 (0부터 번호). patch: topic_category·angle·hook_type·format·target·title_idea·locked 등 / move: -1(앞으로) 1(뒤로)', inputSchema: obj({ index: { type: 'number' }, patch: { type: 'object' }, move: { type: 'number', enum: [-1, 1] } }, ['index']), run: (a) => (a.move ? moveSlot(a.index, a.move) : updateSlot(a.index, a.patch || {})) },
  { name: 'render_request', description: '음성·자막·BGM·모션그래픽 렌더를 워커에 요청 (대사·디자인 승인 필요, 3~6분)', inputSchema: obj({ content_id: str }, ['content_id']), run: async (a) => {
    await requireApproved(a.content_id, 'render');
    await sbAdmin().from('steps').update({ state: 'running', started_at: new Date().toISOString() }).eq('content_id', a.content_id).eq('step', 'render');
    await dispatch('render', { content_id: a.content_id });
    return { ok: true };
  } },
  { name: 'publish_request', description: '유튜브·인스타 업로드를 워커에 요청 (렌더·카피·랜딩·정보글 승인 필요). 외부에 공개되는 작업', inputSchema: obj({ content_id: str, targets: { type: 'array', items: { type: 'string', enum: ['youtube', 'instagram'] } } }, ['content_id']), run: async (a) => {
    await requireApproved(a.content_id, 'publish');
    await sbAdmin().from('steps').update({ state: 'running', started_at: new Date().toISOString() }).eq('content_id', a.content_id).eq('step', 'publish');
    await dispatch('publish', { content_id: a.content_id, targets: a.targets || ['youtube', 'instagram'] });
    return { ok: true };
  } },
];

const rpc = (id: any, result: any) => ({ jsonrpc: '2.0', id, result });
const rpcErr = (id: any, code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(m: any) {
  if (m.id === undefined) return null; // notification
  switch (m.method) {
    case 'initialize':
      return rpc(m.id, { protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'today-policy-fund', version: '0.6.0' },
        instructions: '오늘의 정책자금 숏폼 공장. factory_board 로 현황을 보고, pipeline_advance 로 진행, 검수 대기 단계는 content_get 으로 확인 후 step_decide. 서버 제공자가 없으면 step_brief → 직접 작성 → step_submit. publish_request 는 운영자가 명시적으로 요청할 때만.' });
    case 'ping': return rpc(m.id, {});
    case 'tools/list': return rpc(m.id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'tools/call': {
      const t = TOOLS.find((x) => x.name === m.params?.name);
      if (!t) return rpcErr(m.id, -32602, `알 수 없는 도구: ${m.params?.name}`);
      try {
        const out = await t.run(m.params?.arguments || {});
        return rpc(m.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
      } catch (e: any) {
        return rpc(m.id, { content: [{ type: 'text', text: `오류: ${e.message}` }], isError: true });
      }
    }
    default: return rpcErr(m.id, -32601, `지원하지 않는 메서드: ${m.method}`);
  }
}

export async function POST(req: NextRequest) {
  await hydrateEnv();
  const token = process.env.MCP_TOKEN;
  if (!token) return NextResponse.json({ error: 'MCP 토큰이 없습니다 — 관리자 [연결·키]에서 발급하세요' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${token}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json(rpcErr(null, -32700, 'parse error'), { status: 400 });
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
  }
  const out = await handle(body);
  return out ? NextResponse.json(out) : new NextResponse(null, { status: 202 });
}

export function GET() {
  return new NextResponse('MCP endpoint: POST JSON-RPC', { status: 405, headers: { Allow: 'POST' } });
}
