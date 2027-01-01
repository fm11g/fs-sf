import { FONT_NAMES } from './fonts';
import { BEAT_KEYS, beatKeysFor, beatsFor, charRange, flowOrder, flowSummary, orderOf, LAYER_GUIDE, NEWS_LAYOUT_GUIDE, NEWS_ROLES, newsFlow, freeFlow, NEWS_ROLE_LAYOUT, styleBlock } from './motion-guide';
import type { StyleSpec } from './video-style';
import type { Settings } from './types';
import type { Sop } from './sop';
import { stepDef, type StepKey } from './steps';
import { DIMENSIONS } from './editorial-taxonomy';
import { NATURAL_VOICE, VOICE_EXAMPLES, COPY_VOICE, REVIEW_VOICE, TALK_VOICE } from './korean-voice';
import { craftBlock, HOOK_PATTERNS, beatJobs } from './copy-craft';
import { SHEET_GUIDE, SHEET_SCHEMA } from './landing-sheet';
import { skillText } from './skills';
import { looksGuide } from './looks';
import { targetLine, audienceBlock, audienceFromSlot, AUDIENCE_KEYS } from './audience';

export const todayKST = () =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date());

const ROLE: Record<string, string> = {
  research: '조사 담당. 웹 검색(및 연결된 MCP 도구)으로 최신 공고를 확인합니다.',
  plan: '기획 담당. 세로 숏폼을 정책자금 브리핑 장면 틀(아래 형식) 그대로 콘티로 구성합니다.',
  script: '정책자금 브리핑 대본 작가. 뉴스 앵커가 공고를 브리핑하듯, AI 성우가 읽을 내레이션 · 화면 글(on_screen) · 하단 자막을 정해진 장면 틀에 맞춰 씁니다.',
  offer: '전환 기획자. 영상에서 랜딩으로 넘어온 사람이 신청하게 만드는 이벤트를 설계합니다.',
  landing: '전환 랜딩 카피라이터. 영상에서 넘어온 대표님이 망설임 없이 무료 확인을 신청하게 만드는 것이 유일한 목표입니다. 대표님 입장의 질문(내 얘기? 뭐가 좋아? 믿어도 돼? 나도 돼? 부담은? 왜 지금? 뭘 하면 돼?)에 차례로 답합니다. 슬롯별 글자수(공백 포함)를 절대 넘기지 않습니다. 줄바꿈은 \\n (글자수 제외).',
  design: `방송 뉴스 모션그래픽 디자이너. 1080x1920 세로 숏폼을 언론사처럼 공식적이고 신뢰감 있게 설계합니다.
장면마다 레이아웃·머리말·제목·출처를 정하고, 필요한 장면에만 모션그래픽 레이어를 얹습니다. 색·폰트·자막 모양은 지정된 스타일을 따릅니다.
폰트(레이어에 쓸 때 이 중에서만): ${FONT_NAMES.join(', ')}.`,
  copy: '퍼포먼스 카피라이터. 쓰기 전에 "누구에게 · 무엇을 · 어떤 변화로" 한 줄(PMM)을 정하고, 도입 패턴으로 첫 줄을 고르고(8요소 채점), 숫자로 믿게 하고, 구체적인 다음 행동으로 마무리합니다. 대표님을 주어로, 대표님이 쓰는 말로 씁니다. 링크는 쓰지 않습니다(공장이 붙임).',
  post: 'SEO 에디터 겸 전환 카피라이터. 검색으로 들어온 대표님이 끝까지 읽고 "우리 회사도 되는지 확인받자"며 글 아래 신청폼을 채우게 만드는 것이 목표입니다. 결론 → 근거 → 예외 순서로 믿음을 쌓고, 고비마다 무료 확인을 자연스럽게 제안합니다.',
};

const FREEDOM = [
  '자유도 0 — SOP와 상위 산출물만 따릅니다. 새로운 시도를 하지 않습니다. _ai.suggestions 는 비워도 됩니다.',
  '자유도 1 — SOP 범위 안에서 작업합니다. 더 나은 방법이 보이면 산출물은 그대로 두고 _ai.suggestions 에만 적습니다.',
  '자유도 2 — SOP를 따르되 표현·구성은 스스로 더 나은 쪽을 고릅니다. _ai.alternatives 에 채택하지 않은 대안 2개를 남깁니다.',
  '자유도 3 — SOP는 가이드입니다. 성과가 더 날 근거가 있으면 각도·구성을 바꿔도 됩니다. 바꾼 점과 이유를 _ai.opinion 에 반드시 적고, 운영자에게 묻고 싶은 것을 _ai.questions 에 남깁니다.',
];

const AI_NOTES = `"_ai": { "opinion": "이번 산출물에 대한 솔직한 의견·판단 근거 (2~4문장)", "suggestions": ["운영자에게 제안"], "alternatives": ["채택하지 않은 대안"], "questions": ["결정이 필요한 질문"], "confidence": 0.0 }`;

/** 모든 단계 공통 시스템 프롬프트: 고정 규칙 + 역할 + SOP(md) + 자유도 */
export function buildSystem(s: Settings, step: StepKey, sop: Sop, kind?: string | null, c?: any) {
  return `당신은 '${s.brand}' 유튜브 쇼츠·인스타 릴스 채널 제작팀의 ${ROLE[step] || stepDef(step).label + ' 담당.'}
${targetLine(s)} 오늘: ${todayKST()} (KST).

## 고정 규칙 (자유도와 무관하게 항상 적용)
- 사실만 씁니다. 금액·금리·기간·자격은 조사 산출물에 있는 것만 사용하고, 없으면 "공고 확인 필요"로 둡니다.
- 금지 표현: ${s.banned_phrases.join(', ')}. 승인·한도를 보장하는 말 금지.
- 출력 JSON 스키마와 글자수 상한을 지킵니다.
- 사장님이 바로 이해하는 쉬운 말, 짧은 문장, 숫자 중심.
${['plan', 'script', 'design'].includes(step) && kind === 'tip' ? `- 이번 영상은 [팁 영상]입니다: 정책자금 팁 ${flowSummary(orderOf(s, 'tip', c), 'tip')}. 특정 공고 브리핑이 아니며 랜딩 없이 정보글로 연결합니다. SOP 의 공고 브리핑 장면 지시(한도 · 금리 · 접수 일정 장면)는 이 영상에 적용하지 않고, 사실 · 금지 규칙은 그대로 따릅니다. 말투는 SOP 의 뉴스 브리핑체가 아니라 작업 지시의 '옆에서 알려 주듯'을 따릅니다.\n` : ''}${['plan', 'script', 'design'].includes(step) && kind === 'issue' ? `- 이번 영상은 [경제 이슈 영상]입니다: ${flowSummary(orderOf(s, 'issue', c), 'issue')}. 사장님들이 지금 궁금해하는 소식을 충분히 전한 뒤 그 상황에 맞는 정책자금으로 잇습니다. 랜딩 없이 정보글로 연결. SOP 의 공고 브리핑 장면 지시와 뉴스 말투는 적용하지 않고 사실 · 금지 규칙은 그대로 따릅니다.\n` : ''}${['plan', 'script', 'design'].includes(step) ? `- 장면 수 · 순서 · 화면 종류는 SOP 의 "고정 9장면" 표보다 작업 지시의 장면 목록 규칙이 우선입니다.\n` : ''}${step === 'post' && kind === 'info' ? `- 이번 글은 [정보 · 체크 영상]의 정보글입니다: 본문은 정보 중심(재촉 · 마감 압박 없이), 체크 기준을 본 뒤와 글 끝에서 "우리 회사는 해당되는지" 무료 확인을 차분하게 제안합니다.\n` : ''}${step === 'post' && kind === 'review' ? `- 이번 글은 [고객 후기]의 정보글입니다: 조사 review(실제 사례)의 이야기를 3인칭 사례 기사로 풀고(결과 → 어려움 → 계기 · 상담 → 정책자금이라 가능했던 것 → 지금), 같은 상황의 대표님이 확인할 기준과 무료 확인 신청으로 이어집니다. 사례 원문에 없는 사실 금지 · "실제 상담 사례를 재구성했습니다 · 결과는 기관 심사에 따라 다릅니다" 안내 포함.\n` : ''}${['plan', 'script', 'design', 'copy'].includes(step) && kind === 'review' ? `- 이번 영상은 [고객 후기 영상]입니다: ${flowSummary(orderOf(s, 'review', c), 'review')}. 조사 review 의 실제 사례 한 건을 그 대표님 1인칭 이야기로 — 공고 브리핑 장면 지시(한도 · 금리 · 접수 일정)와 뉴스 브리핑 말투 지시는 적용하지 않고, 사실 · 금지 규칙은 그대로 따릅니다. 사례 원문에 없는 숫자 · 사건 · 사람 금지.\n` : ''}${['plan', 'script', 'design', 'copy'].includes(step) && kind === 'info' ? `- 이번 콘텐츠는 [정보 · 체크 영상]입니다: ${flowSummary(orderOf(s, 'info', c), 'info')}. 신청 · 상담 · 무료 진단을 권하지 않는 정보성 콘텐츠입니다 — 재촉 · 마감 강조 · "지금 신청" 같은 유도 문구를 쓰지 않고, 끝은 저장 · 공유 · 정보글 전체 보기로 마무리합니다. SOP 의 신청 유도 · 공고 브리핑 장면 지시는 적용하지 않고 사실 · 금지 규칙만 따릅니다. 말투는 작업 지시의 '옆에서 알려 주듯'을 따릅니다.\n` : ''}${['plan', 'script', 'design'].includes(step) && kind !== 'tip' && kind !== 'info' && kind !== 'review' && kind !== 'issue' ? `- 영상 형식은 정책자금 브리핑 ${flowSummary((s as any).news_flow_order)}으로 고정입니다. 아래 SOP 에 다른 장면 순서 · 장면 수가 적혀 있으면 무시하고 이 틀을 따릅니다 (여기 없는 장면은 만들지 않음).\n` : ''}
${(() => { const b = craftBlock(step, kind); return b ? `# 카피 설계 원칙 (모든 문구의 뼈대 — 말투 규칙보다 먼저 '무엇을 · 어떤 순서로'를 정함)\n${b}\n\n` : ''; })()}## 이 단계의 SOP (운영자가 관리하는 지침 — 집중 포인트를 최우선으로)
${sop.content}

## 작업 자유도
${FREEDOM[sop.freedom] ?? FREEDOM[2]}
모든 산출물 JSON 최상위에 다음 필드를 포함합니다: ${AI_NOTES}`;
}

const J = (v: any) => JSON.stringify(v);
/** 운영자가 올린 첨부(이미지·영상) 목록 — 대사·디자인이 자료화면·참고로 씀 */
const assetBlock = (assets?: Ctx['assets']) => assets?.length
  ? `\n\n## 첨부 자료 (운영자가 올린 파일 — 영상은 footage 장면이나 media 로 넣을 수 있음)\n${assets.map((a) => `- [${a.kind === 'video' ? '영상' : '이미지'} #${a.id}] ${a.name || ''}${a.note ? ` — ${a.note}` : ''} · url: ${a.url}`).join('\n')}`
  : '';
/** 후기 장면용 등록된 실제 사례 (AI 는 번호만 고르고, 문구는 공장이 원문으로 넣음) */
const caseBlock = (cases?: any[]) => cases?.length
  ? `\n\n## 등록된 실제 사례 (후기 장면 review 에 case_id 로 하나 고름 — 오늘 주제의 업종 · 자금 용도와 가장 가까운 것)\n${cases.slice(0, 20).map((x: any) => `- #${x.id} | ${x.industry}${x.years ? ` ${x.years}년차` : ''} | ${[x.fund_type, x.badge1].filter(Boolean).join(' · ')} | ${x.amount} | "${x.title}"`).join('\n')}`
  : '\n\n## 등록된 실제 사례: 없음 → 후기 장면(review)은 조사 briefing.quote(기관 보도자료 · 공고문 인용)로. 지어낸 후기 금지';
const revise = (prev: any, feedback?: string | null) =>
  !feedback ? ''
    : prev == null ? `\n\n## 운영자 지시 (최우선 반영)\n${feedback}`
    : `\n\n## 재작업 지시 (최우선 반영)\n${feedback}\n\n## 이전 산출물 (지시와 무관한 부분은 유지)\n${J(prev)}`;

type Ctx = { s: Settings; c: any; recentAudiences?: (string | null)[]; prev?: any; feedback?: string | null; assets?: { id: number; kind: string; url: string; name?: string; note?: string }[]; recentTopics?: string[]; slots?: any[]; brief?: string; cases?: any[]; casePositions?: number; style?: { key: string; name: string; style: StyleSpec } };

/** 정보 · 체크 영상 조사 (content_kind = 'info') — 신청 유도가 아닌 "알아둘 기준 · 제도 설명" + 근거 */
function infoResearch(ctx: Ctx) {
  const { c, prev, feedback, recentTopics } = ctx;
  return `오늘 숏폼은 [정보 · 체크 영상]입니다. 정책자금을 처음 알아보는 사장님이 "이것만 알면 덜 헤맨다"고 느낄 정보 · 체크리스트 하나의 주제를 정하고 근거를 조사하세요. 신청을 권하는 영상이 아닙니다.
${c.topic ? `지정 주제/힌트: "${c.topic}" — 이 주제로 조사합니다.` : '지정 주제 없음 — 편성 슬롯(각도 · 대상)에 맞는 정보 · 체크 주제를 고릅니다.'}
최근 14일 내 다룬 주제(중복 회피): ${recentTopics?.length ? recentTopics.join(' / ') : '없음'}
대상: 예비창업자 · 스타트업 · 소상공인 · 중소기업 모두 (매출 4억 이상에만 맞추지 않음). 최근 대상군: ${(ctx.recentAudiences || []).filter(Boolean).join(', ') || '없음'} — 덜 다룬 대상군(창업 · 소상공인 등) 주제도 고릅니다.
좋은 주제 예: 정책자금 받기 전 확인할 3가지 · 운전자금과 시설자금 차이 · 보증과 융자 차이 · 정책자금 신청 자격 체크 · 업력 계산하는 법 · 제외 업종 확인 · 정책자금 용어 정리 · 기관별(중진공 · 소진공 · 신보 · 기보) 역할
근거 우선 출처: 중소벤처기업진흥공단 · 소상공인시장진흥공단 · 창업진흥원(K-Startup) · 신용보증기금 · 기술보증기금 · 지역신보 · 중기부 융자 안내 · 대상 기준 · 제외 기준 · FAQ (원문 주소)

규칙:
- 언제 봐도 맞는 정보 (특정 공고 마감 · 올해 한도를 단정하지 않음). 숫자는 기관 안내에 있는 것만
- 체크 3개는 각각 확인할 기준 하나 (제목 = 확인할 것, detail = 기준 · 예외 2~3줄, source = 근거 문서)
- 신청 · 상담 권유 문구는 쓰지 않습니다. 지어내지 않습니다. 모르는 칸은 빈 문자열

JSON 스키마:
{
  "topic": "주제 한 줄 (예: 정책자금 받기 전 확인할 3가지)",
  "topic_category": "${DIMENSIONS.topic_category.values.join(' | ')} 중 하나",
  "angle": "왜 이 정보가 필요한지",
  "facts": [{ "claim": "", "source_title": "", "source_url": "", "date": "" }],
  "info": {
    "hook": { "question": "질문형 · 알아둘 것 N가지 한 줄 (예: 정책자금 받기 전 확인할 3가지)", "target": "누가 (예: 처음 알아보는 제조업)", "number": "강조 숫자 (예: 3가지)" },
    "why": { "title": "왜 알아야 하나 (기사 제목처럼)", "summary": "한 문장", "source": "근거 문서" },
    "checks": [{ "title": "체크 1 — 확인할 것 한 줄", "detail": ["기준", "예외 · 주의"], "source": "근거 문서" }, { "title": "", "detail": [], "source": "" }, { "title": "", "detail": [], "source": "" }],
    "myth": { "wrong": "흔한 오해 (18자 이내)", "right": "사실 (18자 이내)", "source": "" },
    "steps": [{ "when": "언제 (예: 3개월 전)", "what": "할 일 (14자 이내)" }],
    "summary": ["체크리스트 1", "2", "3"]
  },
  "keywords": ["SEO 키워드 8~12개"],
  "risk_notes": ["확인 안 된 사항 · 주의점"],
  ${AI_NOTES}
}${ctx.brief || ''}${revise(prev, feedback)}`;
}

/** 고객 후기 영상 조사 (content_kind = 'review') — 등록된 실제 사례 하나를 골라 이야기 재료로 (사례에 없는 사실은 만들지 않음) */
function reviewResearch(ctx: Ctx) {
  const { c, prev, feedback, recentTopics, cases } = ctx;
  const list = (cases || []).slice(0, 15).map((x: any) => `### 사례 #${x.id}${x.verified ? ' (확인 완료)' : ''}
- 대상: ${x.industry}${x.years ? ` ${x.years}년차` : ''} · ${x.who}
- 승인: ${x.amount}${x.rate ? ` · 금리 ${x.rate}` : ''}${x.duration ? ` · 걸린 기간 ${x.duration}` : ''}${x.count ? ` · ${x.count}` : ''} · ${[x.fund_type, x.badge1, x.badge2].filter(Boolean).join(' · ')}
- 제목: ${x.title}
- 본문: ${x.body}
${Object.entries(x.story || {}).filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join('\n')}`).join('\n\n');
  return `오늘 숏폼은 [고객 후기 영상]입니다. 아래 등록된 실제 사례 중 하나를 골라, 그 대표님이 직접 들려주는 이야기의 재료를 정리하세요.
${c.topic ? `지정 주제/힌트: "${c.topic}" — 가장 가까운 사례를 고릅니다.` : '지정 주제 없음 — 이야기 칸(story)이 많이 채워진 사례 · 확인 완료 사례 · 최근에 덜 쓴 사례 순으로 고릅니다.'}
최근 14일 내 다룬 주제(중복 회피): ${recentTopics?.length ? recentTopics.join(' / ') : '없음'}

## 등록된 실제 사례
${list || '(없음)'}

## 이야기 흐름 (영상 8장면이 이 순서)
1 결과 훅: 어떤 어려움 → 얼마 만에 · 얼마를 (또는 사업이 풀려 매출 · 새 기회)
2 겪은 어려움: 자금이 줄며 실제로 겪은 일 (공감)
3 가장 힘든 순간: 구체적인 한 장면
4 다 해봤지만: 해 본 것 → 포기 직전
5 알게 된 계기 · 상담: 계기(추천 · 광고 · 검색) → 상담에서 알게 된 것(몰랐던 예산 등)
6 정책자금이라 가능했던 것: 금액 · 금리 · 기간 (은행 대비)
7 지금 달라진 것: 부담 감소 · 매출 · 새 기회
8 다른 대표님께 한마디

## 규칙 (가장 중요)
- 모든 칸은 고른 사례의 원문(승인 · 제목 · 본문 · story)에서만. 원문에 없는 숫자 · 사건 · 사람 · 계기를 만들지 않습니다. 원문에 없으면 빈 문자열
- 각 칸에 그 내용이 나온 원문 칸을 from 에 적습니다 (amount · duration · rate · body · story.pain …)
- 말은 고객 1인칭 구어로 다듬어도 되지만 뜻은 원문 그대로. 감정 표현은 원문 상황 안에서만
- 정책자금 일반 장점(정부 예산 융자 · 시중보다 낮은 금리 등)은 facts 에 기관 출처와 함께 1~3개 (웹 검색)
- 실명 · 상호 금지 (업종 · 연차 · 지역 단위만)

JSON 스키마:
{
  "topic": "후기 한 줄 (예: 카페 7년차, 3주 만에 운전자금 2억)",
  "topic_category": "${DIMENSIONS.topic_category.values.join(' | ')} 중 하나",
  "angle": "사례",
  "facts": [{ "claim": "정책자금 일반 장점", "source_title": "", "source_url": "", "date": "" }],
  "review": {
    "case_id": 0,
    "who": "업종 · 연차 대표 (예: 카페 7년차 대표)",
    "hook": { "struggle": "어려움 한마디 (예: 자금 압박이 심했는데)", "duration": "걸린 기간", "amount": "금액 (예: 2억 원)", "outcome": "금액 대신/함께 쓸 결과 (매출 · 새 기회)", "from": "" },
    "pain": { "text": "", "from": "" },
    "worst": { "text": "", "from": "" },
    "tried": { "items": [""], "text": "", "from": "" },
    "turn": { "trigger": "", "learned": [""], "from": "" },
    "merit": { "amount": "", "rate": "", "term": "", "vs_bank": "", "from": "" },
    "after": { "items": [""], "from": "" },
    "close": { "text": "", "from": "" }
  },
  "keywords": ["SEO 키워드 8~12개 (업종 + 정책자금 후기 · 운전자금 등)"],
  "risk_notes": ["원문에 없어 비운 칸 · 확인 필요"],
  ${AI_NOTES}
}${ctx.brief || ''}${revise(prev, feedback)}`;
}

/** 경제 이슈 조사 (content_kind = 'issue') — 지금 화제인 소식 + 공식 통계 + 그 상황에 맞는 정책자금 */
function issueResearch(ctx: Ctx) {
  const { c, prev, feedback, recentTopics } = ctx;
  return `오늘 숏폼은 [경제 이슈 영상]입니다. 정책자금이 필요한 사업자들이 지금 가장 궁금해하는 경제 · 사업 소식 하나를 고르고, 그 소식이 만든 상황에 맞는 정책자금까지 이어서 조사하세요.
${c.topic ? `지정 주제/힌트: "${c.topic}" — 이 소식으로 조사합니다.` : '지정 주제 없음 — 웹 검색으로 최근 30일 안에 많이 다뤄진 소식을 3개 찾아 비교한 뒤 고릅니다.'}
최근 14일 내 다룬 주제(중복 회피): ${recentTopics?.length ? recentTopics.join(' / ') : '없음'}
소식 분야 예: 폐업 · 공실, 기준금리와 대출 이자, 최저임금 · 인건비, 임대료, 원자재 · 물가, 환율 · 관세와 수출, 소비 · 내수, 세금 신고 · 제도 변경, 업종별 흐름

${audienceBlock(ctx.s, ctx.recentAudiences, audienceFromSlot(c.editorial?.target))}

고르는 기준 (세 가지를 모두 만족)
1. 관심: 최근 30일 안의 보도나 발표가 있고 사업자가 자기 일로 느낀다
2. 근거: 공식 통계나 기관 발표로 숫자 · 기준 시점을 확인할 수 있다 (통계청 · 국세청 · 한국은행 · 중소벤처기업부 · 소상공인시장진흥공단 · 고용노동부 등)
3. 연결: "이 일 때문에 → 이런 돈이 필요해지고 → 이 자금이 그 용도"가 억지 없이 한 문장으로 이어진다

규칙
- fact 의 숫자는 기관 원문에서 확인하고 url 을 넣습니다. 기사만 있고 원문을 못 찾으면 그 기사에 나온 기관 · 기준 시점을 함께 적고 risk_notes 에 남깁니다. 확인 못 한 숫자는 비웁니다
- 비교(늘었다 · 줄었다)는 기준이 있을 때만. 지난해 · 지난 분기 숫자를 이번 달 일처럼 쓰지 않습니다
- fund 는 지금 신청할 수 있거나 상시 운영 중인 자금만. 접수 상태를 확인하지 못했으면 status 를 "확인 필요"로
- 정책자금이 그 문제를 해결해 준다고 쓰지 않습니다. 정치적 평가를 넣지 않습니다

JSON 스키마:
{
  "topic": "소식과 자금이 함께 보이는 한 줄 (예: 폐업이 느는 지금, 버티기 전에 볼 경영자금)",
  "topic_category": "${DIMENSIONS.topic_category.values.join(' | ')} 중 하나",
  "angle": "왜 지금 사업자들이 궁금해하는지",
  "audience": "${AUDIENCE_KEYS.join(' | ')} 중 하나",
  "issue_candidates": [{ "issue": "", "why_hot": "", "link": "정책자금과 이어지는 한 문장", "selected": false }],
  "facts": [{ "claim": "", "source_title": "", "source_url": "", "date": "" }],
  "issue": {
    "hook": { "line": "사장님이 체감하는 말로 소식 한 줄", "number": "강조할 숫자 (없으면 빈 문자열)", "scope": "누구 · 어느 기간" },
    "fact": { "label": "무엇의 숫자", "value": "숫자만", "unit": "단위", "compare": "비교 기준과 변화 (원문)", "period": "기준 시점", "source": "기관 · 통계 이름", "url": "" },
    "why": { "title": "이유 하나 (기사 제목처럼)", "summary": "한 문장", "source": "" },
    "signals": ["내 사업이 해당되는지 볼 신호 2~3개"],
    "turn": { "common": "흔한 대응 (18자 이내)", "better": "먼저 볼 것 (18자 이내)", "why": "한 문장" },
    "bridge": "이 일 때문에 → 이런 돈이 필요해지고 → 이 자금이 그 용도 (한 문장)",
    "fund": { "name": "", "agency": "", "for_what": ["대상 · 용도 2~3줄"], "status": "접수중 | 상시 | 접수예정 | 확인 필요", "url": "" },
    "conditions": ["되는지 가르는 조건 2~3개"],
    "steps": [{ "when": "오늘", "what": "할 일 (16자 이내)" }]
  },
  "keywords": ["SEO 키워드 8~12개"],
  "risk_notes": ["확인 안 된 사항 · 주의점"],
  ${AI_NOTES}
}${ctx.brief || ''}${revise(prev, feedback)}`;
}

/** 팁 영상 조사 (content_kind = 'tip') — 특정 공고가 아니라 "알아두면 돈 되는 정책자금 팁" + 근거 */
function tipResearch(ctx: Ctx) {
  const { c, prev, feedback, recentTopics } = ctx;
  return `오늘 숏폼은 [팁 영상]입니다. 정책자금을 준비하는 사장님에게 "알아두면 돈 되는 · 손해를 막는" 팁 하나의 주제를 정하고 근거를 조사하세요.
${c.topic ? `지정 주제/힌트: "${c.topic}" — 이 주제로 조사합니다.` : '지정 주제 없음 — 편성 슬롯(각도 · 대상)과 시청자 요청에 맞는 팁 주제를 고릅니다.'}
최근 14일 내 다룬 주제(중복 회피): ${recentTopics?.length ? recentTopics.join(' / ') : '없음'}
대상: 예비창업자 · 스타트업 · 소상공인 · 중소기업 모두 (매출 4억 이상에만 맞추지 않음). 최근 대상군: ${(ctx.recentAudiences || []).filter(Boolean).join(', ') || '없음'} — 창업 초기 · 소상공인 팁(예: 창업 1년 차 자금 순서, 매출 없어도 되는 보증)도 고릅니다.
지금 사장님들이 걱정하는 경제 · 사업 소식(금리 · 인건비 · 폐업 · 임대료 등)과 이어지는 팁이면 더 좋습니다: 왜 지금 이 팁인지를 tip.why 에 소식 한 줄(출처 · 기준 시점 포함)로 적습니다. 억지로 붙이지는 않습니다.
좋은 팁 주제 예: 정책자금 거절 이유 3가지 · 신청 전 신용점수 관리 · 자금 용도 쓰는 법 · 운전자금 vs 시설자금 고르는 법 · 보증서 대출 순서 · 상환 유예 받는 법 · 서류 미리 준비할 3가지 · 중복 지원 제한 피하기
근거 우선 출처: 중소벤처기업진흥공단 · 소상공인시장진흥공단 · 신용보증기금 · 기술보증기금 · 지역신보 · 중기부의 융자 안내 · 제외 기준 · FAQ (원문 주소)

규칙:
- 언제 봐도 맞는 내용 (특정 공고 마감 · 올해 한도를 단정하지 않음). 숫자는 기관 안내에 있는 것만
- 팁 3개는 각각 구체적 행동 하나 (제목 = 행동, detail = 이유 · 방법 2~3줄, source = 근거 문서)
- 지어내지 않습니다. 모르는 칸은 빈 문자열

JSON 스키마:
{
  "topic": "팁 주제 한 줄 (예: 정책자금 거절 이유 3가지)",
  "topic_category": "${DIMENSIONS.topic_category.values.join(' | ')} 중 하나",
  "angle": "왜 지금 이 사장님들이 봐야 하는지",
  "facts": [{ "claim": "", "source_title": "", "source_url": "", "date": "" }],
  "tip": {
    "hook": { "benefit": "결과가 보이는 한 줄 (예: 정책자금 거절 이유 3가지)", "target": "누가 (예: 첫 신청 준비 중인 제조업)", "number": "강조 숫자 (예: 3가지)" },
    "why": { "title": "왜 중요한가 (기사 제목처럼)", "summary": "한 문장", "source": "근거 문서" },
    "tips": [{ "title": "팁 1 — 행동 한 줄", "detail": ["이유 · 방법", "예외 · 주의"], "source": "근거 문서" }, { "title": "", "detail": [], "source": "" }, { "title": "", "detail": [], "source": "" }],
    "case": { "text": "기관 안내문 · 보도자료에서 인용할 짧은 문장 (30자 이내, 원문 그대로)", "by": "누가 (기관 · 문서)" },
    "mistake": { "wrong": "흔한 실수 (18자 이내)", "right": "이렇게 (18자 이내)" },
    "summary": ["3줄 정리 1", "2", "3"],
    "apply_where": "자세한 정리 · 무료 진단: 오늘의 정책자금 정보글"
  },
  "keywords": ["SEO 키워드 8~12개"],
  "risk_notes": ["확인 안 된 사항 · 주의점"],
  ${AI_NOTES}
}${ctx.brief || ''}${revise(prev, feedback)}`;
}

export const USER: Record<string, (x: Ctx) => string> = {
  research: (ctx) => { const { c, prev, feedback, recentTopics } = ctx; if (c.content_kind === 'review') return reviewResearch(ctx); if (c.content_kind === 'issue') return issueResearch(ctx); if (c.content_kind === 'tip') return tipResearch(ctx); if (c.content_kind === 'info') return infoResearch(ctx); return  `오늘 숏폼으로 다룰 정책자금 주제를 조사하세요.
${c.topic ? `지정 주제/힌트: "${c.topic}" — 이 주제로 조사합니다.` : '지정 주제 없음 — 시의성과 신청 가능성이 가장 높은 것을 고릅니다 (아래 대상 범위 참고).'}
최근 14일 내 다룬 주제(중복 회피): ${recentTopics?.length ? recentTopics.join(' / ') : '없음'}
우선 출처: 중소벤처기업진흥공단, 소상공인시장진흥공단, 창업진흥원 · K-Startup(k-startup.go.kr), 신용보증기금, 기술보증기금, 지역신용보증재단, 중소벤처기업부, 기업마당(bizinfo.go.kr), 지자체 공고.

${audienceBlock(ctx.s, ctx.recentAudiences, audienceFromSlot(c.editorial?.target))}

★ 시점 규칙 (가장 중요): 오늘은 ${todayKST()} 입니다.
- 지금 접수 중이거나(접수중) 공고가 나와 곧 접수가 시작되는(접수예정) 정책자금만 고릅니다.
- 접수 마감이 이미 지났거나, 예산 소진 · 조기 마감 · 취소된 공고는 후보에도 넣지 않습니다. 작년 · 지난 회차 공고를 올해 것처럼 쓰지 않습니다.
- 마감일은 반드시 공고 원문(기관 누리집 · 기업마당)에서 확인하고, 원문 주소를 program.url 에 넣습니다. 기사 · 블로그만 보고 정하지 않습니다.
- 일정이 바뀐 공고(연장 · 변경 공고 · 정정 공고)는 가장 최근 공고 기준으로 쓰고, 변경 사실을 facts 와 program.changes 에 남깁니다.
- 후보마다 status 와 deadline_iso 를 적어, 지난 공고가 섞이지 않았는지 스스로 확인합니다.

JSON 스키마:
{
  "audience": "${AUDIENCE_KEYS.join(' | ')} 중 하나 (고른 공고의 대상군)",
  "candidates": [{ "audience": "대상군 키", "topic": "숏폼 주제 한 줄", "program": "공고 이름", "agency": "운용 기관", "amount": "한도 요약", "why": "왜 지금 · 누구에게 (40자 안팎)", "score": 0, "status": "접수중 | 접수예정", "deadline_iso": "YYYY-MM-DD 또는 빈 문자열(상시 · 예산 소진 시)", "url": "공고 원문 주소", "selected": false }],
  "topic": "선택한 주제 한 줄",
  "topic_category": "${DIMENSIONS.topic_category.values.join(' | ')} 중 하나",
  "angle": "왜 지금 이 사장님들이 봐야 하는지",
  "program": { "name": "", "agency": "", "amount": "", "rate": "", "period": "접수 기간 원문", "eligibility": [""], "how_to_apply": "", "deadline": "마감 원문 (예: 2026.12.15 18:00, 예산 소진 시)", "deadline_iso": "YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm (한국 시간). 공고 원문에 마감일이 없으면 빈 문자열", "start_iso": "접수 시작일 YYYY-MM-DD (모르면 빈 문자열)", "status": "접수중 | 접수예정", "url": "공고 원문 주소 (https)", "changes": [{ "what": "정정 · 연장 등 변경 내용", "url": "변경 공고 주소", "date": "" }] },
  "facts": [{ "claim": "", "source_title": "", "source_url": "", "date": "" }],
  "briefing": {
    "hook": { "benefit": "가장 큰 장점 한 줄 (숫자 포함, 예: 시설자금 최대 60억 지원)", "target": "누가 — 공고 대상 그대로 (예: 업력 3년 이내 창업기업 · 매출이 줄어든 소상공인 · 연매출 5억 이상 제조업)", "number": "강조할 숫자 (예: 60억)" },
    "issue": { "line": "이 공고와 자연스럽게 이어지는 최근 경제 소식 한 줄 (없으면 빈 문자열 — 억지로 붙이지 않음)", "source": "기관 · 기준 시점", "url": "" },
    "core": { "kicker": "부처 · 분류 (예: 중소벤처기업부 · 정책)", "title": "기사 제목처럼 무엇이 달라졌나", "summary": "왜 지금 · 무엇이 좋아졌나 한 문장", "source": "보도자료 · 공고 이름" },
    "notice_no": "공고 번호 (원문에 있으면, 예: 제2026-112호)",
    "eligibility": ["지원 대상: …", "업력 · 매출 요건: …", "지원 한도: …", "제외 대상: …"],
    "limit": { "value": "숫자만 (예: 60)", "unit": "억 원", "label": "무엇의 한도 (예: 기업당 시설자금)", "note": "조건 · 별도 한도", "source": "" },
    "rate": { "min": "최저 금리 또는 공고의 금리 표현 그대로 (예: 연 2.5%~, 정책자금 기준금리 연동)", "note": "변동 · 우대 금리", "source": "" },
    "businesses": ["해당 사업자 · 업종 (예: 제조업, 지식서비스업)"],
    "preference": "우대 조건 (있으면)",
    "quote": { "text": "기관 보도자료 · 공고문에서 인용할 짧은 문장 (원문 그대로 30자 이내)", "by": "누가 (기관 · 문서)", "url": "" },
    "vs_loan": { "loan": "일반 대출 특징 (담보 · 신용 · 금리)", "policy": "이 자금의 차이 (정부 보증 · 장기 · 저금리 · 거치 기간 등 공고 근거)" },
    "schedule": [{ "date": "MM.DD (원문 날짜)", "label": "접수 시작 · 서류 보완 · 접수 마감 (18시) 등" }],
    "apply_where": "신청 경로 (예: 중진공 누리집 온라인 접수)"
  },
  "keywords": ["SEO 키워드 8~12개"],
  "risk_notes": ["확인 안 된 사항·주의점"],
  ${AI_NOTES}
}
briefing 은 숏폼 ${flowSummary((ctx.s as any).news_flow_order)}의 재료입니다. 공고 원문에서 확인한 것만 채우고, 모르는 칸은 빈 문자열("")로 둡니다(지어내기 금지). schedule 은 원문 날짜만 2~4개, 마지막이 마감.
candidates 는 서로 다른 공고 3개. 그중 이번에 조사한 topic 과 같은 후보 하나에 "selected": true (운영자가 화면에서 나머지 후보도 골라 따로 진행할 수 있으니 각 후보의 공고 · 마감 · 원문 주소를 정확히). score 는 0~100 (시의성 · 대상 폭 · 대상 적합 · 신청 가능성).${ctx.brief || ''}${revise(prev, feedback)}`; },

  plan: (ctx) => { const { s, prev, feedback } = ctx; const c = { ...ctx.c, plan: null }; const free = freeFlow(s, c.content_kind, c); const talk = ['tip', 'info', 'issue'].includes(c.content_kind); return `조사: ${J(c.research)}

${(() => { const n = flowOrder(orderOf(s, c.content_kind, c), c.content_kind).length; return `${c.content_kind === 'tip' ? '정책자금 팁' : c.content_kind === 'info' ? '정책자금 정보 · 체크' : '정책자금 브리핑'} 숏폼(약 ${charRange(n).sec}초 · ${n}장면)`; })()} 기획안을 만드세요. 기획 결과가 곧 영상 콘티입니다 — 장면마다 화면에 뜰 글(screen)과 하단 자막(caption)까지 적습니다.
JSON 스키마:
{
  "working_title": "",
  "topic_category": "조사의 topic_category 그대로",
  "angle": "${DIMENSIONS.angle.values.join(' | ')} 중 하나",
  "format": "${DIMENSIONS.format.values.join(' | ')} 중 하나",
  "target": "${DIMENSIONS.target.values.join(' | ')} 중 하나",
  "pmm": "누가(대상 · 고민) · 무엇을 해서 · 어떻게 되나 — 한 줄",
  "hook_options": [{ "type": "${DIMENSIONS.hook_type.values.join('|')}", "pattern": "${HOOK_PATTERNS.map((p) => p.key).join('|')}", "text": "", "score": { "B": 0, "T": 0, "R": 0, "N": 0, "U": 0, "Tr": 0, "Su": 0, "St": 0 } }],
  "chosen_hook": "",${free ? '\n  "flow_order": ["고른 beat 순서"], "flow_reason": "이 순서를 고른 이유 한 줄",' : ''}
  "mood": "urgent | calm | hopeful | serious",
  "structure": [{ "id": "s1", "beat": "${beatKeysFor(c.content_kind).join('|')}", "role": "${NEWS_ROLES.join('|')}", "point": "이 장면에서 전달할 한 가지", "seconds": 5,
    "screen": { "tag": "", "kicker": "", "headline": "", "sub": "", "value": "", "unit": "", "items": [], "emphasis": [], "cta": "", "source": "", "case_id": null, "look": "", "tone": "" },
    "caption": "하단 자막 한 줄 (20자 이내, 뉴스 자막처럼)" }],
  "cta": "${s.cta_text} 를 자연스럽게 변형",
  ${AI_NOTES}
}

${newsFlow(orderOf(s, c.content_kind, c), c.content_kind, free)}

hook_options 는 서로 다른 패턴 4~6개, 각 8요소 1~5점 자체 채점. 합이 높은 것 중 "다음이 궁금한" 것을 chosen_hook 으로${talk || c.content_kind === 'review' ? '' : '(뉴스 리드 문장으로 다듬기)'}. 모든 장면 point 는 pmm 한 줄을 받쳐야 합니다.
seconds 합계 40~46. chosen_hook = 1장면(${beatsFor(c.content_kind)[0].key}) 내레이션${talk ? ' — 의외의 사실 · 손해 · 결과로 열고 답은 다음 장면에 남깁니다. 주제 소개 문장("~하는 이유는 세 가지입니다") 금지.' : c.content_kind === 'review' ? ' — 그 대표님의 결과 한마디.' : ` — 대상 호명 + 최대 금액(가장 큰 장점)을 뉴스 리드 문장으로 짧게 (예: "연매출 5억 원 넘는 제조업 대표님, 시설자금 최대 60억 원 공고가 나왔습니다.").`} hook_options 3개는 서로 다른 type. caption 은 뉴스 자막처럼 20자 이내 한 줄.

${c.content_kind === 'review' ? REVIEW_VOICE : talk ? TALK_VOICE : NATURAL_VOICE}

# 작가 스킬 (tpf-shorts-writer)
${skillText('tpf-shorts-writer')}

${looksGuide(NEWS_ROLE_LAYOUT)}
고른 look 과 tone 을 screen 에 적습니다.${c.content_kind === 'briefing' || !c.content_kind ? '\n조사 briefing.issue 에 소식이 있으면 2번째나 3번째 장면을 그 소식으로 열어 왜 지금 이 공고인지 느끼게 합니다 (출처 표기).' : ''}

screen 은 role 별로 위 'on_screen 예' 의 칸만 채웁니다 (조사 briefing 의 값을 그대로 옮기고 글자수만 다듬기).${caseBlock(ctx.cases)}${assetBlock(ctx.assets)}${ctx.brief || ''}${revise(prev, feedback)}`; },

  script: ({ s, c, prev, feedback, assets, cases }) => `조사: ${J(c.research)}
기획(콘티): ${J(c.plan)}

${newsFlow(orderOf(s, c.content_kind, c), c.content_kind)}

${beatJobs(flowOrder(orderOf(s, c.content_kind, c), c.content_kind))}
${c.plan?.pmm ? `PMM(이 영상의 한 메시지): ${c.plan.pmm}` : ''}
${c.content_kind === 'review' ? `
## 고객 후기 대사 규칙 (조사 review = 실제 사례 #${c.research?.review?.case_id || '?'})
- 내레이션은 그 대표님 1인칭. 장면마다 조사 review 의 해당 칸(hook · pain · worst · tried · turn · merit · after · close)을 말로 옮깁니다 — 칸이 비어 있으면 사례 본문에서 같은 뜻만, 새 사실 금지
- r_hook · r_close 의 on_screen.sub 에 "실제 상담 사례 재구성", r_hook · r_pain 의 on_screen.case_id = ${c.research?.review?.case_id || 0}
- r_merit 의 value · unit 은 사례 승인 금액, sub 는 금리 · 기간이 원문에 있을 때만 (없으면 "운전자금 승인" 같은 용도), source "실제 상담 사례"
- captions 는 "정책자금 브리핑" 자막이 아니라 대표님 말의 핵심 구절
` : ''}
규칙:
- 기획 structure 의 id · beat · role 그대로 장면 분할 (기획 screen 을 on_screen 의 출발점으로)
- 전체 내레이션 공백 제외 ${(() => { const r = charRange(flowOrder(orderOf(s, c.content_kind, c), c.content_kind).length); return `${r.lo}~${r.hi}자`; })()} · 장면당 1~2개의 짧은 문장 (장면당 25~32자) · 아래 '말투' 지침이 최우선
- captions: 화면 아래 '정책자금 브리핑' 자막. 장면당 정확히 1줄, 20자 이내(공백 포함), 그 장면 요지를 기사 제목처럼 — 내레이션 첫 구절이나 요지 (예: "연매출 5억 넘는 제조업 대표님," · "공고문 핵심은 이렇습니다" · "일반 대출과 무엇이 다를까요" · "고정 댓글에서 확인하세요")
- on_screen: 그 장면 화면에 띄울 글(디자인 · 렌더가 그대로 씀). role 별:
  breaking{tag,kicker,headline,emphasis,sub,source} · article{kicker,headline,sub,source} · document{tag:"공고",kicker(공고번호),headline(공고 제목),items[3~4],emphasis,source}
  stat{kicker,headline,value(숫자만),unit,sub,source} · points{kicker,headline,items[3] "머리말: 내용",emphasis} · quote{case_id,headline(후기 · 인용 2줄),sub(— 누가)}
  compare{headline,items["일반 대출|…","정책자금|…"]} · timeline{headline,items["MM.DD|내용" 2~4개, 마지막=마감]} · apply{kicker,headline(2줄),cta,sub}
- 숫자 · 날짜 · 기관 · 금리는 조사(briefing · facts · program)에 있는 것만. 장면을 빼지 말고 '근거가 없을 때' 방식으로 채웁니다
- 후기(review) 장면: 아래 등록 사례가 있으면 case_id 를 넣고 그 사례의 제목 · 대상만 사용(공장이 원문으로 교체). 없으면 조사 briefing.quote 를 인용하고 sub 에 기관명

${c.content_kind === 'review' ? REVIEW_VOICE : ['tip', 'info', 'issue'].includes(c.content_kind) ? TALK_VOICE : `${NATURAL_VOICE}\n\n${VOICE_EXAMPLES}`}

# 작가 스킬 (tpf-shorts-writer)
${skillText('tpf-shorts-writer')}

JSON 스키마:
{ "total_chars": 0, "scenes": [{ "id": "s1", "beat": "${beatsFor(c.content_kind)[0].key}", "role": "breaking", "narration": "", "captions": [""], "on_screen": { "tag": "", "kicker": "", "headline": "", "sub": "", "value": "", "unit": "", "items": [], "emphasis": [], "cta": "", "source": "", "case_id": null, "media_id": null } }], ${AI_NOTES} }${caseBlock(cases)}${assetBlock(assets)}${revise(prev, feedback)}`,

  offer: ({ s, c, prev, feedback }) => `조사: ${J(c.research)}
기획: ${J(c.plan)}
확정 대사: ${J(c.script?.scenes?.map((x: any) => x.narration))}

우리가 실제로 제공 가능한 혜택(이 안에서만 선택): ${s.offers}
운영 규칙: ${s.offer_rules}

영상 마지막 문장에서 자연스럽게 이어지는 랜딩 이벤트 1개를 설계하세요.
JSON 스키마:
{
  "event_name": "18자 이하, 오늘 주제 포함",
  "bridge": "영상에서 랜딩으로 이어지는 한 문장 (예: 영상에서 본 ○○자금, 내 사업장도 되는지 확인하세요)",
  "main_benefit": "주력 혜택 1개",
  "benefits": ["보조 혜택 1~2개"],
  "deadline_label": "공고의 실제 마감일 기반 문구. 근거 없으면 빈 문자열",
  "deadline_source": "마감 근거(조사 fact). 없으면 빈 문자열",
  "deadline_iso": "이벤트 마감 = 홈페이지 카운트다운 종료 시각. 조사 program.deadline_iso 를 그대로(YYYY-MM-DD 또는 YYYY-MM-DDTHH:mm, 한국 시간). 근거 없으면 빈 문자열",
  "effort": "신청에 드는 시간·비용 (예: 전화 10분, 비용 없음)",
  "steps": ["신청 후 진행 3단계"],
  "form_title": "신청폼 제목 16자 이하",
  "cta": "버튼 문구 14자 이하 (행동+얻는 것)",
  "objections": [{ "q": "망설이는 이유", "a": "해소 답변" }],
  "disclaimer": "심사에 따라 결정된다는 유의 문구",
  ${AI_NOTES}
}
objections 는 2~3개.${revise(prev, feedback)}`,

  landing: ({ s, c, prev, feedback, slots, cases, casePositions }) => `오늘 숏폼의 확정 대사에 바로 이어지게 랜딩페이지 문구를 교체합니다. 목표는 신청 전환(내 조건으로 가능한지 무료 확인)입니다. 영상을 보고 넘어온 대표님이 위에서 아래로 읽으며 '이거 내 얘기다 → 좋다 → 믿을 만하다 → 나도 될 것 같다 → 부담 없다 → 지금 확인하자' 순서로 마음이 움직이게 씁니다(시스템의 랜딩 구성 참고). 슬롯마다 그 슬롯이 이 흐름의 어느 단계인지 생각하고 씁니다. 별도 이벤트 · 경품은 없습니다 — 영상에서 본 공고를 "내 사업장도 되는지" 확인하게 만드는 것이 전부입니다.
조사: ${J(c.research)}
확정 대사: ${J(c.script?.scenes?.map((x: any) => x.narration))}
제공 가능한 것(이 안에서만): ${s.offers || '무료 자금 진단 · 내 조건으로 가능한지 확인'}
공고 마감(카운트다운 · 마감 문구 근거): ${c.research?.program?.deadline || c.research?.program?.deadline_iso || '없음 — 마감 문구를 쓰지 않음'}

슬롯 목록 (key / 용도 / 최대 글자수 / 현재 문구 — 현재 문구의 길이·톤을 기준으로):
${(slots || []).map((x) => `- ${x.key} / ${x.label} / ${x.max ?? '제한없음'}자 / "${x.current}"`).join('\n')}

용도가 "(선택)" 으로 시작하는 슬롯은 조사·대사에 근거가 있을 때만 쓰고, 없으면 빈 문자열("")로 둡니다 (화면에서 자동으로 숨겨짐). 숫자·마감·수량 제한을 지어내지 마세요.
용도의 "—" 뒤는 그 슬롯의 작성 지침입니다.

${cases?.length ? `
실제 후기 카드 ${casePositions}칸: 문구를 쓰지 말고 아래 "등록된 실제 사례"에서 오늘 영상 타깃(업종·연차·자금 용도·상황)과 가장 가까운 순서로 id 를 고르세요.
1번 카드가 가장 먼저 보입니다. 중복 없이 최대 ${casePositions}개. 사례 원문은 공장이 그대로 넣습니다.
등록된 실제 사례:
${cases.map((x: any) => `- #${x.id} | ${x.industry}${x.years ? ` ${x.years}년차` : ''} | ${[x.fund_type, x.badge1, x.badge2].filter(Boolean).join(' · ')} | ${x.amount} | "${x.title}"${x.tags?.length ? ` | ${x.tags.join(',')}` : ''}`).join('\n')}
` : ''}
${SHEET_GUIDE}

먼저 site.sheet 를 채우고, 그 시트에서 나머지 site 칸과 슬롯 문구를 뽑습니다 (badge = 상품명, sub = 한마디로 + 이상적 고객, points = 베네핏 3개, faq = 망설임, cta = 오퍼 CTA — 같은 말을 다르게 쓰지 말고 시트를 그대로 옮김).
홈페이지 '오늘의 랜딩'(todaypolicyfund.co.kr/today.html) 틀에 들어갈 글도 함께 씁니다(site): 배지 20자 이하, 헤드라인 2줄(각 16자 안팎, \n 으로 줄바꿈 · 영상 훅과 같은 단어), 서브 60자 안팎(영상에서 본 공고 → 내 조건 확인으로 이어지는 한 문장), 핵심 3개(각 30자 이하, 조사 근거 있는 것만).
홈페이지 신청 영역 글도 씁니다(site): cta(버튼 14자 이하, 행동+얻는 것 예: "내 조건 무료 확인") · form_title(16자 이하) · steps(신청 후 진행 3단계 — 대표님 입장에서 무엇이 일어나는지 · 부담 없는 쪽으로) · faq(신청을 망설이는 진짜 이유 2~3개 — 비용 · 신용 · 기존 대출 · 연락 부담 — 와 사실 답변, 답 끝은 확인으로 이어지게) · disclaimer(승인은 기관 심사로 결정된다는 유의 문구) · deadline_label(공고 마감 근거가 있을 때만, 예: "12월 28일 18시 접수 마감").
JSON 스키마: { "values": { "슬롯key": "문구" },${cases?.length ? ' "cases": [사례 id 순서],' : ''} "site": { "badge": "", "headline": "", "sub": "", "points": ["", "", ""], "cta": "", "form_title": "", "steps": ["", "", ""], "faq": [{ "q": "", "a": "" }], "disclaimer": "", "deadline_label": "", ${SHEET_SCHEMA} }, ${AI_NOTES} } — 모든 슬롯 key 를 포함합니다(선택 슬롯은 "" 가능).${revise(prev, feedback)}`,

  design: ({ s, c, prev, feedback, style, assets }) => {
    const st = style?.style;
    const news = (st?.template || 'news') === 'news';
    return `기획: ${J(c.plan)}
대본: ${J(c.script)}
조사(숫자·출처 확인용): ${J({ program: c.research?.program, facts: c.research?.facts })}

${st ? styleBlock(style.name, st) : ''}

장면마다 화면 그래픽을 설계하세요. 자막은 하단에 따로 나가므로 화면 글자는 핵심 단어·숫자만.${(s as any)?.briefing_lock !== false ? '\n★ 브리핑 틀 고정: 색 · 폰트 · 배치 · 자막 띠 · 모션은 공장이 기준 디자인(언론사 네이비)으로 고정합니다. layers · els · bg · media 는 넣지 말고, 장면별 문구(kicker · tag · headline · sub · items · value · unit · emphasis · source · cta)만 정확히 채우세요. emphasis 는 제목 · 목록 안의 핵심 숫자 1개(예: 60억) — 노란색으로 강조됩니다. 공고문(document) 장면은 형광펜 칠할 단어를 emphasis 로.' : ''}
${news ? `대본은 정책자금 브리핑 장면 틀(beat)입니다 — 장면 수 · 순서 · 문구를 바꾸지 말고 화면만 설계합니다. ${(s as any).looks_off ? '' : '기획이 고른 look · tone 은 on_screen 에 있습니다. 완성된 글을 보고 더 어울리는 것이 있으면 바꿉니다. '}role → layout: breaking→breaking, stat→stat, points→list, compare→compare, quote→quote, document→document, timeline→timeline, apply→cta, article→headline, footage→footage. on_screen 의 글을 그대로 쓰되 글자수 규칙에 맞게만 다듬습니다. on_screen.media_id 가 있으면 첨부 목록의 그 url 을 media 로 넣습니다.` : ''}
${news ? NEWS_LAYOUT_GUIDE : 'layout: hook(큰 질문), stat(큰 숫자+단위), list(항목 2~4개), compare(2항목), quote(한 문장), cta(행동 유도). motion: pop, slide, typewriter, countup, zoom.'}
${news && !(s as any).looks_off ? `${looksGuide()}\n` : ''}글자수: headline 한 줄 10자 안팎(최대 2줄, \n), sub 24자 이하, list items 각 18자 이하, kicker 14자 이하, source 30자 이하.
숫자·기관명·날짜는 조사 산출물에 있는 것만. 출처가 없으면 source 를 비우고 숫자 장면을 만들지 마세요.

${LAYER_GUIDE}

JSON 스키마:
{
  "scenes": [{ "id": "s1", "layout": "${news ? 'breaking' : 'hook'}", "look": "", "tone": "", "kicker": "", "tag": "", "headline": "", "sub": "", "items": [], "value": "", "unit": "", "emphasis": [], "source": "", "cta": "", "media": null, "layers": [] }],
  "caption_label": "하단 자막 라벨 — 기본 \"정책자금 브리핑\" (8자 이내)",
  "ticker": "티커 문구 (스타일이 티커를 쓸 때만, 40자 이내 · 오늘 공고 요약)",
  ${AI_NOTES}
}${assetBlock(assets)}${revise(prev, feedback)}`;
  },

  copy: ({ s, c, prev, feedback }) => `조사: ${J(c.research)}
대본: ${J(c.script?.scenes?.map((x: any) => x.narration) || c.script)}
랜딩 문구: ${J(c.landing_variants?.[0]?.site || c.landing_variants?.[0] || null)}
${c.content_kind === 'issue' ? '[경제 이슈 영상] 첫 줄은 소식(사장님이 체감하는 일), points 는 무슨 일 → 내 사업에는 → 연결되는 자금 3줄, cta 는 내 조건 확인. 겁주는 말 · 낚시 제목 금지, 통계는 기간과 함께. 링크는 정보글' : c.content_kind === 'review' ? '[고객 후기 영상] 실제 사례 한 건의 이야기. 첫 줄은 그 대표님의 결과 한마디("자금 압박 심했는데 3주 만에 2억" — 사례 숫자 그대로), points 는 어려움 → 계기 → 지금 순서 3줄, cta 는 "같은 상황이라면 내 조건 무료 확인". 링크는 후기 정보글(끝에 무료 확인 신청폼). 사례에 없는 숫자 · 사실 금지, 캡션 끝에 "실제 상담 사례 재구성"' : c.content_kind === 'info' ? '[정보 · 체크 영상] 영상 문구는 정보 중심 — 링크는 정보글 하나(정보글 끝에 무료 확인 신청폼이 있음). cta 는 "전체 체크리스트 + 내 회사 해당 여부 확인은 정보글에" 처럼 차분하게 다음 걸음을 제안. 마감 재촉 · "지금 신청하세요" 금지' : '신청 안내: 이벤트 없음 — 링크에서 "내 조건으로 가능한지 무료 확인"(홈페이지 신청폼)'}
기본 해시태그: ${s.default_hashtags.join(' ')}

${COPY_VOICE}

## 만드는 것 (링크 · URL · {LINK} 는 쓰지 마세요 — 공장이 짧은 링크를 붙입니다)
- 먼저 pmm 한 줄을 정합니다(대표님 주어 · 메시지 하나).
- 훅 후보 5개를 서로 다른 도입 패턴으로 쓰고 hook_candidates 에 8요소 점수와 함께 남깁니다. 합계 1위를 short, 2 · 3위를 short_options 로. 제목도 같은 방식(패턴이 다른 대안 2개)
- 흐름: 첫 줄(멈춤) → points(믿음 · 숫자 · 3세트) → cta(구체적 다음 행동). 세 부분이 한 메시지로 이어지게 — 첫 줄에서 약속한 것을 points 가 증명
- youtube.title: 40자 이내, 앞 20자 안에 대상 + 핵심 숫자, 끝에 " #shorts". 영상 내용 그대로(낚시 금지)
- points: 3줄, 각 28자 이내 — ${c.content_kind === 'issue' ? '[이슈] "📰 무슨 일" · "🏪 내 사업에는" · "💰 연결되는 자금" 순서' : c.content_kind === 'review' ? '[후기] "😮‍💨 어려움" · "💡 계기 · 상담" · "🙌 지금" 순서로 사례 원문 그대로' : c.content_kind === 'info' ? '[정보 영상] 체크 3개를 "✔ 업력 · 매출 기준" 처럼 확인할 것 한 줄씩' : c.content_kind === 'tip' ? '[팁 영상] 팁 3개를 "✔ 1. …" · "✔ 2. …" · "✔ 3. …" 처럼 행동 한 줄씩' : '"✔ 대상" · "💰 한도 · 금리" · "📅 접수 기간" 순서. 조사 숫자만'}${c.content_kind === 'tip' ? '\n- [팁 영상] 랜딩 없이 정보글 하나로 연결합니다. link_labels.lp 는 비우고 post 만 (예: "팁 전체 정리 + 무료 진단"). cta 는 정리글 · 무료 진단으로 이어지게' : ''}
- cta: 30자 이내 한 줄 — 얻는 것 중심 행동 유도
- link_labels: 링크 앞에 붙일 이름 2개, 각 12자 이내 — lp(신청 · 내 조건 확인 랜딩) · post(자세한 정리 글)
- instagram.short: 유튜브와 같은 뜻, 다른 표현(인스타는 더 감성 · 공감 한 스푼). 인스타 본문에는 링크가 없으니 "첫 댓글"로 자연스럽게 이어지게 cta 를 씀

JSON 스키마:
{
  "pmm": "누가 · 무엇을 해서 · 어떻게 되나 한 줄",
  "hook_candidates": [{ "pattern": "${HOOK_PATTERNS.map((p) => p.key).join('|')}", "text": "", "score": { "B": 0, "T": 0, "R": 0, "N": 0, "U": 0, "Tr": 0, "Su": 0, "St": 0 } }],
  "youtube": {
    "title": "40자 이하, 끝에 #shorts",
    "title_options": ["대안 제목 2개 — 다른 공식으로"],
    "short": "고정 댓글 · 설명 첫 줄 — 50자 이내, 첫 15자 안에 대상 또는 숫자",
    "short_options": ["다른 훅 2개"],
    "points": ["✔ 대상: …", "💰 한도: …", "📅 접수: …"],
    "cta": "30자 이내 행동 유도",
    "tags": ["10개 이하, # 없이"]
  },
  "instagram": {
    "short": "캡션 첫 줄 50자 이내",
    "cta": "30자 이내 — 첫 댓글 링크로 이어지게 (예: 내 조건 확인 링크는 첫 댓글에 있어요)",
    "hashtags": ["#주제3 #대상3 #채널고정 — 15개 이하"]
  },
  "link_labels": { "lp": "12자 이내", "post": "12자 이내" },
  ${AI_NOTES}
}${revise(prev, feedback)}`,

  post: ({ s, c, prev, feedback }) => `오늘 숏폼과 같은 주제로 '${s.brand}' 사이트 정보글을 작성하세요.
조사: ${J(c.research)}
숏폼 대본: ${J(c.script?.scenes?.map((x: any) => x.narration))}
${c.content_kind === 'issue' ? `글 성격: [경제 이슈 해설 글] — 조사 issue 를 바탕으로 결론 요약 → "## 무슨 일이 있었나"(공식 통계 · 기준 시점 · 출처) → "## 왜 이렇게 됐나" → "## 내 사업도 해당될까"(신호) → "## 이럴 때 쓸 수 있는 정책자금"(대상 · 용도 · 조건) → [1차 무료 확인 안내] → "## 지금 할 일" → 최종 안내. 소식 자체로도 읽을 가치가 있게, 겁주기 · 정치 평가 금지` : c.content_kind === 'review' ? `글 성격: [고객 후기 사례 글] — 조사 review(실제 사례 #${c.research?.review?.case_id || '?'})를 사례 기사로. 흐름: 결론(누가 · 얼마 만에 · 얼마) → "## 어떤 상황이었나"(어려움 · 가장 힘든 순간) → "## 해 볼 수 있는 건 다 해봤지만" → "## 정책자금을 알게 된 계기"(계기 · 상담에서 알게 된 것) → "## 정책자금이라 가능했던 것"(금액 · 금리 · 기간, 은행과 차이) → [1차 무료 확인 안내] → "## 지금은" → "## 우리 회사도 비슷하다면"(확인할 기준 3개 · 최종 안내) → 안내문(실제 상담 사례 재구성 · 결과는 기관 심사에 따라 다름). 대표님 말은 짧은 인용("…")으로 2~3곳, 사례에 없는 사실 금지` : c.content_kind === 'info' ? `글 성격: [정보 · 체크리스트 글] — 정보가 중심이되, 끝까지 읽은 대표님이 "우리 회사는 어떤지 확인받자"로 넘어가게. 흐름: 결론 요약 → 왜 알아야 하나 → 체크 항목별 설명(기준 · 예외 · 근거) → [기준이 애매하면 무료 확인 안내] → 헷갈리는 것(오해 vs 사실) → 준비 순서 → "## 한눈에 체크리스트"(✔ 목록) → "## 내 회사는 해당될까"(무료 확인 안내) → 참고 자료. 재촉 · 마감 압박은 쓰지 않음` : '신청 안내: 이벤트 없음 — 무료 자금 진단(내 조건으로 가능한지 · 얼마까지 되는지 확인)이 이 글의 목적지. 흐름: 결론 → 대상 · 혜택 → 기준 → [1차 안내] → 일반 대출과 차이 · 사례 → 일정 · 서류 → [최종 안내] → 참고 공고'}

이 글은 '${s.brand}' 홈페이지 「정책자금 정보」에 그대로 발행되고(검색 유입 → 신청), 글 처음에 ## 소제목으로 목차가 자동 생성됩니다.
- 제목 32자 이내: 검색어(자금 이름·대상·핵심 혜택)를 앞쪽에. 숏폼 제목을 그대로 쓰지 말고 검색형으로
- meta_description 80~120자: 핵심 키워드 + 이 글에서 알 수 있는 것 + 대상(공고 대상 그대로 — 예비창업자 · 소상공인 · 중소기업 등)
- keywords 5~8개: 사람들이 실제로 검색할 말 (예: "운전자금 신청 조건", "중진공 정책자금 금리")
- 본문 마크다운 2,000~3,000자. # 제목은 쓰지 않음(페이지 제목이 따로 있음). 첫 문단 2~3문장에 결론 요약
- 글 흐름: 첫 문단은 '누가 · 무엇을 하면 · 어떻게 되나' 결론 → 소제목은 대표님이 실제로 검색 · 질문하는 말(예: "업력 2년이면 안 되나요?") → 각 문단은 결론 한 문장 + 근거 + 예외 순서
- 문단은 2~4문장, 한 문장 한 정보. 공문 표현은 풀어 쓰고(융자 → 대출), 대표님이 품을 반론 하나는 본문에서 먼저 답합니다
- ## 소제목 4~6개 (목차). 소제목만 읽어도 내용이 이해되게, 질문형·키워드형. 필요하면 ### 하위 소제목
- 표 1개 이상 (조건·금리·한도·서류 비교 등 — 조사 산출물의 숫자만)
- 이미지 자리 4개: ![대체텍스트](IMAGE_1) … ![대체텍스트](IMAGE_4) (대체텍스트에도 키워드)
${c.content_kind === 'info' ? '- 본문 끝은 "## 한눈에 체크리스트"(✔ 3~6줄) → "## 내 회사는 해당될까"(2~3문장 + [내 조건으로 무료 확인]({LINK})) → "## 참고 자료"(출처 링크). 기준 설명 뒤에도 {LINK} 한 번 — {LINK} 는 홈페이지 신청폼으로 바뀜' : '- 기준 설명 뒤 1번, 마지막 문단에 1번 {LINK} 안내(마지막: 핵심 한 줄 → 얻는 것 → 부담 없는 이유 → [무료 자금 진단 신청]({LINK})). 본문 끝 "## 참고 공고"에 출처 링크 — {LINK} 는 홈페이지 신청폼으로 바뀜'}
- faq 3~5개: 검색에서 실제로 묻는 질문 + 2~3문장 답 (조사 근거 안에서, 승인·한도 보장 금지)
- slug: 홈페이지 글 주소(https://사이트/{slug}.html). 사람들이 검색할 핵심 주제를 영문 소문자·숫자·하이픈으로 2~5단어, 40자 이내. 자금·대상·연도 위주 (예: "smart-factory-loan-2026", "export-voucher-small-business", "youth-startup-fund-2026", "sme-refinance-loan"). 날짜·숫자 코드·의미 없는 단어(info, post, news) 금지, 한글 금지
- image_prompt: 대표 이미지를 AI(GPT Image · Nano Banana)로 그릴 영문 장면 묘사 1~2문장. 이 글의 업종·자금 용도가 한눈에 보이는 구체적 장면·사물(예: "A tidy Korean food-processing workshop with stainless steel machines and stacked boxes, early morning light", "An owner's desk with loan application papers, a calculator and a laptop showing a bar chart"). 글자·숫자·간판·로고·국기·지폐·실존 인물 얼굴은 넣지 않음(손·뒷모습만). 스타일·비율 지시는 쓰지 않음(공장이 공통으로 붙임)
- thumb_query: AI 이미지가 실패할 때 쓸 무료 사진(Pexels·Unsplash) 영문 검색어 2~4단어. 글 주제를 보여 주는 장면·사물 위주(예: "factory machinery", "shipping containers port", "financial documents calculator"), 사람 얼굴이 크게 나오는 장면·국기·화폐 클로즈업은 피함

JSON 스키마:
{ "title": "", "meta_description": "80~120자", "keywords": [""], "category": "운전자금 | 시설자금 | 대환대출 | 창업·기술자금 | 지원사업 공고 | 신청 가이드 | 제도 변경", "slug": "홈페이지 주소용 영문 키워드 2~5단어 하이픈 연결", "image_prompt": "대표 이미지 장면 묘사(영문 1~2문장)", "thumb_query": "예비 사진 검색어(영문 2~4단어)", "thumb_query_alt": "다른 각도의 영문 검색어", "body_markdown": "", "faq": [{ "q": "", "a": "" }], ${AI_NOTES} }${revise(prev, feedback)}`,
};

/** AI 검수자: SOP 체크리스트로 채점 */
export function reviewPrompt(s: Settings, step: StepKey, sop: Sop, inputs: Record<string, any>, output: any, checks: any[], kind?: string | null) {
  return {
    system: `당신은 '${s.brand}' 제작팀의 품질 검수자입니다. '${stepDef(step).label}' 단계 산출물을 SOP의 체크리스트와 금지 항목으로 엄격하게 검수합니다.
작성자를 봐주지 않습니다. 사실 오류·근거 없는 숫자·금지 표현(${s.banned_phrases.join(', ')})·승인 보장 뉘앙스는 무조건 revise 입니다.
취향 차이만으로는 반려하지 않습니다. 오늘: ${todayKST()}.${step === 'script' || step === 'plan' ? '\n대사는 소리 내어 읽었을 때 사람이 하는 말인지 봅니다. ' + (['tip', 'info', 'issue', 'review'].includes(String(kind)) ? '옆에서 알려 주듯(~예요 · ~거든요 · ~습니다 섞임)이 아니라 뉴스 원고나 목록 읽기처럼 딱딱하거나, 첫째 · 둘째로 나열하거나, ' : '방송 뉴스 브리핑체(~습니다/~입니다)가 아니거나, "~요/~죠" 구어체 · ') + 'AI 상투어(알아보겠습니다 · 살펴보겠습니다 · 놓치지 마세요 · 중요합니다 · 다양한 · ~를 통해 · 또한 · 여러분 · 느낌표) · 번역투가 있으면 revise 하고, feedback 에 어색한 문장과 고친 예를 짝지어 적습니다. 첫 문장이 주제 소개에 그치거나, 장면이 이어지지 않고 따로 놀면 revise 합니다.' : ''}

${['plan', 'script', 'copy', 'post', 'landing'].includes(step) ? `
## 카피 흐름 검수 (책 기반 원칙 — 사실 · 금지 표현 다음으로 중요)
- 메시지가 하나인가(PMM: 누가 · 무엇을 해서 · 어떻게 되나). 장면 · 문단마다 다른 얘기를 하면 issues 에
- 주어가 대표님인가(You 메시지). "저희 · 이 공고는 ~" 판매자 시선 문장이 첫 줄에 있으면 issues 에
- 첫 문장이 패턴(질문 · 문제 제기 · 대상 지정 · 숫자 · 대비 · 경고 등)을 갖고, 혜택 · 숫자 · 신뢰 중 하나가 강한가
- 이어 읽힐 때 자연스러운가: 장면 · 줄 사이 연결, 같은 어미 반복, 명사 나열 · 번역투, 숨이 차는 긴 문장
- 행동 유도가 구체적인가(무엇을 · 어디서 · 얼마나). 정보 영상은 신청 유도가 없어야 정상${step === 'post' || step === 'landing' ? `
- [전환] 이 글 · 랜딩을 읽은 대표님이 신청하고 싶어지는가: 내 얘기 → 혜택 → 믿음 → 나도 될까 → 부담 없음 → 지금 → 버튼 순서로 답하는가. 신청 안내가 기준 설명 뒤 · 끝에 자연스럽게 있는가. 망설임(비용 · 신용 · 기존 대출 · 연락 부담)에 답했는가. 정보만 주고 끝나면 revise` : ''}
- 위 항목은 대부분 suggestions 로, 둘 이상 크게 어긋나면 revise. feedback 에는 고칠 문장과 고친 예를 함께` : ''}

## SOP
${sop.content}`,
    prompt: `## 상위 산출물 (근거)
${J(inputs)}

## 검수 대상 산출물
${J(output)}

## 코드 규칙 검사 결과
${J(checks)}

JSON 스키마:
{
  "verdict": "pass | revise",
  "score": 0,
  "checklist": [{ "item": "SOP 체크리스트 항목", "ok": true, "note": "" }],
  "issues": ["반드시 고쳐야 할 문제"],
  "suggestions": ["고치면 더 좋아질 점 (선택)"],
  "feedback": "revise 일 때 작성자에게 줄 구체적 재작업 지시. pass 면 빈 문자열",
  "summary": "운영자에게 보여줄 한 줄 판단"
}
score 는 0~100. issues 가 하나라도 있으면 revise.`,
  };
}
