/**
 * Claude 에게 주는 디자인·모션 지침 (디자인 단계 · 편집기 "Claude 에게 모션 요청" · 스타일 추출 공용)
 */
import { FONT_NAMES, VIDEO_FONTS } from './fonts';
import type { StyleSpec } from './video-style';

export const NEWS_LAYOUT_GUIDE = `언론사 템플릿 레이아웃 (layout):
- breaking: 속보 오프닝. tag(속보·단독·공고·마감임박 중 1개) + kicker(기관명) + headline(2줄, 줄바꿈 \\n) + sub(대상 한 줄) + source
- headline: 흰 기사 카드. kicker(부처·분류) + headline(기사 제목처럼, 2줄) + sub(요약 1~2줄) + source
- stat: 큰 숫자. kicker(무엇의 숫자인지) + headline(짧은 제목) + value(숫자만, 예 "60") + unit("억 원") + sub(조건·예외) + source(필수)
- list: 요점 번호. headline + items 2~4개(각 18자 이내, "대상: …" 처럼 머리말+내용)
- compare: 두 패널 비교. headline + items 정확히 2개 "라벨|내용" (두 번째가 강조 패널)
- quote: 인용. headline(인용문 그대로, 2~3줄) + sub(누가 말했나: 기관·보도자료)
- document: 공고문 요약 카드. tag("공고") + kicker(공고 번호) + headline(공고 제목) + items 3~5줄 + emphasis(형광펜 칠할 단어) + source
- timeline: 일정. headline + items "날짜|내용" 2~4개 (마지막이 마감, 빨간 점)
- cta: 안내. kicker + headline(2줄) + cta(어디서 확인하는지) + sub(무료·심사 안내)
- footage: 자료화면. media(첨부 영상·이미지 — 아래 '첨부 자료' 목록의 url) + kicker + headline(1~2줄 제목) + sub(자료 설명) + source("자료: 중진공 홍보영상" 처럼). 첨부 영상이 있을 때만
공통: emphasis = headline 안에서 강조할 단어(숫자·핵심어 1~2개). source = 출처(기관 + 문서명), 숫자가 나오면 반드시.
media(footage 외 레이아웃도 가능): { "url": 첨부 url, "kind": "video"|"image", "fit": "cover"|"contain", "start": 영상 시작 초, "label": "자료화면" } — breaking·headline 에 넣으면 배경 영상으로 깔림(어둡게 처리)
원칙: 왼쪽 정렬 · 한 장면 한 메시지 · 이모지 금지 · 과장·감탄 표현 금지 · 첫 장면은 breaking 또는 headline · 마지막은 cta.`;

/**
 * 정책자금 뉴스 브리핑 흐름 — 기획·대사·디자인이 같이 따르는 기본 구성 (운영자가 고른 참고 영상 9장면)
 * role → 레이아웃: 대사의 role 을 디자인이 그대로 레이아웃으로 씀
 */
export const NEWS_ROLE_LAYOUT: Record<string, string> = {
  breaking: 'breaking', stat: 'stat', points: 'list', compare: 'compare', quote: 'quote',
  document: 'document', timeline: 'timeline', apply: 'cta', article: 'headline', footage: 'footage',
};
export const NEWS_ROLES = Object.keys(NEWS_ROLE_LAYOUT);

/**
 * ★ 정책자금 브리핑 9장면 (기본 · 고정 순서) — 조사 · 기획 · 대사 · 디자인 · 렌더가 같은 틀을 씀
 *  beat = 그 장면이 전할 내용, role = 화면 틀(레이아웃). 순서: 핵심·장점 → 핵심 내용 → 요건·자격 → 최대 한도 → 금리·대상 사업자 → 후기 → 일반 대출과 차이 → 접수 일정 → 내 조건 확인
 */
export type Beat = { key: string; role: string; label: string; sec: number; screen: string; on: string; narr: string; cap: string; research: string; fallback: string };
export const BRIEFING_BEATS: Beat[] = [
  {
    key: 'hook', role: 'breaking', label: '핵심·장점 (오프닝)', sec: 5,
    screen: '속보 태그 + 기관 + 2줄 큰 제목(최대 금액 노랑 강조) + 빨간 선 + 대상 한 줄 + 출처',
    on: 'tag "속보"(또는 공고·마감임박) · kicker 기관명 · headline "제조업 시설자금\\n최대 60억 지원" · emphasis ["60억"] · sub "연매출 5억 이상 제조업 대상" · source "중진공 2026년 신시장진출지원자금 공고"',
    narr: '"연매출 5억 원 넘는 제조업 대표님, 시설자금 최대 60억 원 공고가 나왔습니다."',
    cap: '연매출 5억 넘는 제조업 대표님,',
    research: 'briefing.hook (가장 큰 장점 한 줄 · 대상 · 최대 금액)',
    fallback: '없음 — 반드시 있어야 함',
  },
  {
    key: 'core', role: 'article', label: '핵심 내용', sec: 5,
    screen: '흰 기사 카드: 분류(부처 · 정책) + 기사 제목 2줄 + 요약 1줄 + 출처',
    on: 'kicker "중소벤처기업부 · 정책" · headline "제조업 설비투자\\n정책자금 확대된다" · sub "올해 하반기 시설자금 예산이 늘어 신청 문턱이 낮아졌습니다" · source "중기부 보도자료"',
    narr: '"중기부가 하반기 시설자금 예산을 늘렸습니다. 신청 문턱도 낮아졌습니다."',
    cap: '설비투자 정책자금 확대',
    research: 'briefing.core (무엇이 · 왜 지금 달라졌나 · 출처)',
    fallback: '공고 목적·지원 규모 요약으로 기사 카드',
  },
  {
    key: 'eligibility', role: 'document', label: '요건·자격', sec: 5,
    screen: '공고문 카드: "공고" + 공고 번호 + 공고 제목 + 요건 3~4줄(첫 줄·핵심 형광펜) + 출처',
    on: 'tag "공고" · kicker "제2026-112호" · headline "2026 신시장진출지원자금\\n시설자금 공고" · items ["지원 대상: 업력 3년 이상 제조업","매출 요건: 연매출 5억 원 이상","지원 한도: 기업당 최대 60억 원","제외: 휴·폐업, 세금 체납 기업"] · emphasis ["업력 3년","5억"] · source "중진공 누리집"',
    narr: '"공고문 핵심은 이렇습니다. 업력 3년, 연매출 5억 원 이상 제조업입니다."',
    cap: '공고문 핵심은 이렇습니다',
    research: 'briefing.eligibility[] · briefing.notice_no',
    fallback: '공고 번호가 없으면 kicker 비움',
  },
  {
    key: 'limit', role: 'stat', label: '최대 한도', sec: 4,
    screen: '큰 숫자: 무엇의 한도인지 + 짧은 제목 + 숫자(카운트업) + 단위 + 조건 한 줄 + 출처',
    on: 'kicker "기업당 지원 한도" · headline "시설자금 최대 한도" · value "60" · unit "억 원" · sub "운전자금은 별도 한도 적용" · source "중진공 공고 제2026-112호"',
    narr: '"지원 한도는 기업당 최대 60억 원입니다. 운전자금은 별도입니다."',
    cap: '기업당 최대 60억 원까지 지원됩니다',
    research: 'briefing.limit {value, unit, note, source}',
    fallback: '한도가 공고에 없으면 지원 총 규모(예산)로',
  },
  {
    key: 'rate', role: 'points', label: '최저 금리·해당 사업자', sec: 5,
    screen: '번호 목록 3줄: 금리 · 대상 업종 · 우대 (머리말: 내용)',
    on: 'kicker "금리 · 대상" · headline "최저 금리와 대상 사업자" · items ["금리: 정책자금 기준금리 연동","대상: 제조업 · 지식서비스업","우대: 수출 · 스마트공장 기업"] · emphasis ["기준금리"] · source "공고문"',
    narr: '"금리는 정책자금 기준금리 연동, 제조업과 지식서비스업이 대상입니다."',
    cap: '금리와 대상 업종은 이렇습니다',
    research: 'briefing.rate {min, note} · briefing.businesses[] · briefing.preference',
    fallback: '금리 숫자가 공고에 없으면 "금리: 공고 기준금리 연동" 처럼 공고 표현 그대로',
  },
  {
    key: 'review', role: 'quote', label: '받은 후기', sec: 5,
    screen: '큰 따옴표 + 후기 한 줄(2줄) + 누구 (— 업종 · 연차 대표)',
    on: 'case_id(아래 등록 사례 번호) · headline "설비 바꾸고\\n납기가 빨라졌습니다" · sub "제조업 7년차 대표 · 시설자금"',
    narr: '"먼저 받은 한 제조업체 대표는 납기가 빨라졌다고 전했습니다."',
    cap: '먼저 받은 대표의 이야기입니다',
    research: '(등록된 실제 사례 — 조사가 아니라 [실제 사례] 목록에서 고름) · 사례가 없을 때 briefing.quote',
    fallback: '등록 사례가 없으면 기관 보도자료 · 공고문 인용(briefing.quote)으로 — 지어낸 후기 금지',
  },
  {
    key: 'diff', role: 'compare', label: '일반 대출과 차이', sec: 4,
    screen: '두 패널: 위 일반 대출(회색) ▼ 아래 정책자금(파랑 강조)',
    on: 'headline "일반 대출과 차이" · items ["일반 대출|담보 · 신용 위주, 한도 제한","정책자금|정부 보증, 장기 저금리"]',
    narr: '"일반 대출과 무엇이 다를까요. 정부 보증으로 장기 저금리가 가능합니다."',
    cap: '일반 대출과 무엇이 다를까요',
    research: 'briefing.vs_loan {loan, policy}',
    fallback: '공고에 비교 근거가 없으면 제도 일반 특징(정부 보증 · 장기 상환)만 — 숫자 비교 금지',
  },
  {
    key: 'schedule', role: 'timeline', label: '접수 일정', sec: 4,
    screen: '세로 타임라인 2~4줄(날짜 · 내용) — 마지막 줄 = 마감(빨간 점)',
    on: 'headline "접수 일정" · items ["11.20|온라인 접수 시작","11.24|서류 보완 기간","11.28|접수 마감 (18시)"]',
    narr: '"접수는 11월 20일부터 28일 오후 6시까지입니다."',
    cap: '접수는 11월 20일부터 28일까지',
    research: 'briefing.schedule[{date,label}] (공고 원문 날짜만)',
    fallback: '시작일을 모르면 "공고|공고 게시" + "마감일|접수 마감" 2줄 · 상시 접수면 "상시|예산 소진 시 마감"',
  },
  {
    key: 'check', role: 'apply', label: '내 조건으로 확인', sec: 4,
    screen: '신청 방법: 작은 머리말 + 2줄 제목 + 흰 버튼 띠(빨간 선 + ↓) + 무료·심사 안내',
    on: 'kicker "신청 방법" · headline "내 조건으로\\n가능한지 확인" · cta "고정 댓글 링크에서 30초 확인" · sub "상담은 무료 · 승인은 기관 심사로 결정"',
    narr: '"내 조건으로 가능한지 고정 댓글에서 30초 만에 확인하세요."',
    cap: '고정 댓글에서 확인하세요',
    research: '—',
    fallback: '없음 — 반드시 마지막',
  },
];
/**
 * ★ 정책자금 팁 9장면 (v51 · content_kind = 'tip') — 공고가 아니라 "알아두면 돈 되는 팁" 영상. 랜딩 없이 정보글로 연결
 * 같은 화면 틀(role)을 써서 디자인 · 렌더는 그대로. 순서: 오프닝 → 왜 중요한가 → 팁 1 · 2 · 3 → 사례 → 흔한 실수 → 3줄 정리 → 내 조건 확인
 */
export const TIP_BEATS: Beat[] = [
  { key: 't_hook', role: 'breaking', label: '팁 오프닝', sec: 5, screen: '태그 "팁"(또는 체크·주의) + 분류 + 2줄 큰 제목(핵심 숫자 노랑) + 대상 한 줄',
    on: 'tag "팁" · kicker "정책자금 신청 전 체크" · headline "정책자금 거절\\n이유 3가지" · emphasis ["3가지"] · sub "신청 전 대표님이 꼭 볼 것" · source ""',
    narr: '"매출은 멀쩡한데 정책자금에서 떨어졌다면, 이 세 가지 중 하나예요."', cap: '매출은 괜찮은데 왜 떨어질까', research: 'tip.hook {benefit, target, number}', fallback: '없음 — 반드시 있어야 함' },
  { key: 't_why', role: 'article', label: '왜 중요한가', sec: 5, screen: '흰 기사 카드: 분류 + 제목 2줄 + 요약 1줄 + 출처',
    on: 'kicker "정책자금 · 심사" · headline "서류보다 먼저\\n보는 것이 있습니다" · sub "심사 기관은 상환 능력과 자금 용도를 먼저 확인합니다" · source "중진공 융자 안내"',
    narr: '"심사에서는 매출보다 갚을 수 있는지, 어디에 쓸지를 먼저 보거든요."', cap: '매출보다 먼저 보는 것', research: 'tip.why {title, summary, source}', fallback: '팁 주제의 배경 한 줄' },
  { key: 't_tip1', role: 'document', label: '팁 1', sec: 5, screen: '카드: 태그 "TIP 1" + 제목 + 설명 2~3줄(핵심 형광펜) + 출처',
    on: 'tag "TIP 1" · headline "세금 체납부터\\n정리하세요" · items ["체납이 있으면 대부분 접수 제한","분납 확인서로 예외 인정되는 경우도"] · emphasis ["체납"] · source "중진공 융자 제외 기준"',
    narr: '"그래서 체납부터 확인해야 해요. 남아 있으면 접수부터 막힙니다."', cap: '체납이 있으면 접수부터 막힘', research: 'tip.tips[0] {title, detail[], source}', fallback: '조사 facts 첫 번째' },
  { key: 't_tip2', role: 'document', label: '팁 2', sec: 5, screen: '카드: 태그 "TIP 2" + 제목 + 설명 2~3줄 + 출처',
    on: 'tag "TIP 2" · headline "자금 용도를\\n숫자로 적으세요" · items ["견적서 · 계약서로 용도 증빙","막연한 운영비는 감점"] · emphasis ["견적서"] · source ""',
    narr: '"그다음이 돈 쓸 곳이에요. 운영비라고만 쓰면 약하고, 견적서가 있어야 합니다."', cap: '"운영비"라고만 쓰면 약해요', research: 'tip.tips[1]', fallback: '조사 facts 두 번째' },
  { key: 't_tip3', role: 'document', label: '팁 3', sec: 5, screen: '카드: 태그 "TIP 3" + 제목 + 설명 2~3줄 + 출처',
    on: 'tag "TIP 3" · headline "신용점수는\\n신청 3개월 전에" · items ["카드론 · 현금서비스 정리","연체 기록은 즉시 해소"] · emphasis ["3개월"] · source ""',
    narr: '"의외로 많이 놓치는 게 신용점수예요. 석 달 전에는 챙겨야 늦지 않아요."', cap: '신용점수는 석 달 전부터', research: 'tip.tips[2]', fallback: '조사 facts 세 번째' },
  { key: 't_case', role: 'quote', label: '사례', sec: 5, screen: '큰 따옴표 + 사례 한 줄(2줄) + 누구',
    on: 'case_id(등록 사례) · headline "용도를 다시 쓰고\\n승인됐습니다" · sub "제조업 5년차 대표 · 운전자금"',
    narr: '"한 제조업 대표는 용도를 다시 정리한 뒤 승인을 받았습니다."', cap: '먼저 해 본 대표의 이야기', research: '(등록된 실제 사례) · 없으면 tip.case', fallback: '등록 사례가 없으면 기관 안내문 인용 — 지어낸 후기 금지' },
  { key: 't_mistake', role: 'compare', label: '흔한 실수', sec: 4, screen: '두 패널: 위 흔한 실수(회색) ▼ 아래 이렇게(파랑 강조)',
    on: 'headline "이렇게 하면 손해" · items ["흔한 실수|여러 기관에 동시 신청","이렇게|조건 맞는 한 곳부터"]',
    narr: '"급하다고 여러 곳에 한꺼번에 넣는 분이 많은데, 조건 맞는 한 곳이 먼저예요."', cap: '급할수록 한 곳부터', research: 'tip.mistake {wrong, right}', fallback: '일반 원칙만 — 숫자 비교 금지' },
  { key: 't_sum', role: 'points', label: '3줄 정리', sec: 4, screen: '번호 목록 3줄',
    on: 'kicker "정리" · headline "신청 전 3가지" · items ["체납 정리","용도는 숫자로","신용은 3개월 전"]',
    narr: '"체납, 돈 쓸 곳, 신용점수. 신청서보다 이 셋이 먼저입니다."', cap: '신청서보다 이 셋이 먼저', research: 'tip.summary[3]', fallback: '팁 1~3 제목' },
  { key: 't_check', role: 'apply', label: '내 조건으로 확인', sec: 4, screen: '신청 방법: 머리말 + 2줄 제목 + 흰 버튼 띠 + 무료·심사 안내',
    on: 'kicker "무료 자금 진단" · headline "내 조건으로\\n가능한지 확인" · cta "고정 댓글 정리글에서 30초 진단" · sub "상담은 무료 · 승인은 기관 심사로 결정"',
    narr: '"내 조건으로 가능한지는 고정 댓글 정리글에서 30초면 확인됩니다."', cap: '고정 댓글에서 확인하세요', research: '—', fallback: '없음 — 반드시 마지막' },
];
/**
 * ★ 정보 · 체크 9장면 (v58 · content_kind = 'info') — 신청을 유도하지 않는 정보성 영상.
 * "알고 나면 덜 헤매는" 체크리스트 · 제도 설명. 끝은 신청이 아니라 저장 · 공유 · 정보글 전체 보기로 마무리
 * 순서: 질문 오프닝 → 왜 알아야 하나 → 체크 1 · 2 · 3 → 헷갈리는 것 → 준비 순서 → 체크리스트 정리 → 저장해 두세요
 */
export const INFO_BEATS: Beat[] = [
  { key: 'i_hook', role: 'breaking', label: '질문 오프닝', sec: 5, screen: '태그 "체크"(또는 정보) + 분류 + 2줄 큰 질문형 제목(핵심 숫자 노랑) + 대상 한 줄',
    on: 'tag "체크" · kicker "정책자금 기초" · headline "정책자금 받기 전\\n확인할 3가지" · emphasis ["3가지"] · sub "처음 알아보는 대표님이라면" · source ""',
    narr: '"정책자금 공고, 다 읽고 나서야 대상이 아닌 걸 알게 되는 경우가 많아요."', cap: '다 읽고 나서야 아는 것', research: 'info.hook {question, number, target}', fallback: '없음 — 반드시 있어야 함' },
  { key: 'i_why', role: 'article', label: '왜 알아야 하나', sec: 5, screen: '흰 기사 카드: 분류 + 제목 2줄 + 요약 1줄 + 출처',
    on: 'kicker "정책자금 · 기초" · headline "모르면 시간만\\n쓰게 됩니다" · sub "기관마다 대상과 순서가 다릅니다" · source "중진공 융자 안내"',
    narr: '"기관마다 보는 기준이 달라서 그래요. 세 가지만 보면 금방 걸러집니다."', cap: '세 가지만 보면 걸러져요', research: 'info.why {title, summary, source}', fallback: '주제의 배경 한 줄' },
  { key: 'i_check1', role: 'document', label: '체크 1', sec: 5, screen: '카드: 태그 "CHECK 1" + 제목 + 설명 2~3줄(핵심 형광펜) + 출처',
    on: 'tag "CHECK 1" · headline "업력과 매출\\n기준부터" · items ["기관마다 업력 · 매출 기준이 다름","사업자등록일 기준으로 계산"] · emphasis ["업력"] · source "중진공 융자 대상"',
    narr: '"먼저 업력이에요. 사업자등록일부터 세는데, 여기서 꽤 갈립니다."', cap: '업력은 등록일부터', research: 'info.checks[0] {title, detail[], source}', fallback: '조사 facts 첫 번째' },
  { key: 'i_check2', role: 'document', label: '체크 2', sec: 5, screen: '카드: 태그 "CHECK 2" + 제목 + 설명 2~3줄 + 출처',
    on: 'tag "CHECK 2" · headline "자금 종류를\\n구분하세요" · items ["운전자금: 인건비 · 원자재","시설자금: 기계 · 공장"] · emphasis ["운전자금"] · source ""',
    narr: '"업력이 맞으면 돈의 종류를 봐요. 월급이나 재료비면 운전자금, 기계면 시설자금입니다."', cap: '월급은 운전, 기계는 시설', research: 'info.checks[1]', fallback: '조사 facts 두 번째' },
  { key: 'i_check3', role: 'document', label: '체크 3', sec: 5, screen: '카드: 태그 "CHECK 3" + 제목 + 설명 2~3줄 + 출처',
    on: 'tag "CHECK 3" · headline "제외 대상인지\\n확인하세요" · items ["세금 체납 · 휴폐업은 제외","일부 업종은 지원 불가"] · emphasis ["제외"] · source ""',
    narr: '"그런데 둘 다 맞아도 안 되는 회사가 있어요. 체납이 있거나 제외 업종인 경우입니다."', cap: '다 맞아도 안 되는 경우', research: 'info.checks[2]', fallback: '조사 facts 세 번째' },
  { key: 'i_myth', role: 'compare', label: '헷갈리는 것', sec: 4, screen: '두 패널: 위 흔한 오해(회색) ▼ 아래 사실(파랑 강조)',
    on: 'headline "많이 헷갈리는 것" · items ["오해|정책자금은 무상 지원","사실|대부분 갚는 융자"]',
    narr: '"정책자금은 무상 지원이 아니라, 대부분 갚는 융자입니다."', cap: '많이 헷갈리는 것', research: 'info.myth {wrong, right, source}', fallback: '기관 안내 원칙 — 숫자 비교 금지' },
  { key: 'i_steps', role: 'timeline', label: '준비 순서', sec: 4, screen: '세로 타임라인 2~4줄(시점 · 할 일) — 마지막 줄 = 신청 직전',
    on: 'headline "이 순서로 준비" · items ["3개월 전|신용 · 체납 정리","1개월 전|서류 · 견적서","신청 직전|기관 · 자금 선택"]',
    narr: '"석 달 전에는 신용을, 한 달 전에는 서류를 준비합니다."', cap: '준비는 이 순서로', research: 'info.steps[2~4] {when, what}', fallback: '체크 1~3 순서대로' },
  { key: 'i_sum', role: 'points', label: '체크리스트 정리', sec: 4, screen: '번호 목록 3줄 (✔ 체크리스트)',
    on: 'kicker "체크리스트" · headline "이 세 가지만" · items ["✔ 업력 · 매출 기준","✔ 자금 종류 구분","✔ 제외 대상 확인"]',
    narr: '"업력, 돈의 종류, 제외 대상. 공고를 열면 이 순서로 보면 됩니다."', cap: '공고는 이 순서로', research: 'info.summary[3]', fallback: '체크 1~3 제목' },
  { key: 'i_save', role: 'apply', label: '저장해 두세요', sec: 4, screen: '마무리: 머리말 + 2줄 제목 + 흰 띠(정보글 안내) — 신청 · 상담 권유 없음',
    on: 'kicker "체크리스트 저장" · headline "필요할 때\\n꺼내 보세요" · cta "전체 정리는 고정 댓글 정보글에" · sub "저장 · 공유해 두면 다음 공고 때 바로 확인"',
    narr: '"전체 체크리스트는 고정 댓글 정보글에 정리해 두었습니다. 저장해 두세요."', cap: '저장해 두고 꺼내 보세요', research: '—', fallback: '없음 — 반드시 마지막 · 신청 권유 금지' },
];
/**
 * ★ 고객 후기 8장면 (v63 · content_kind = 'review') — 등록된 실제 사례(landing_cases)를 고객 1인칭 이야기로.
 * 흐름: 결과 훅(얼마나 빨리 · 얼마) → 겪은 어려움 → 가장 힘든 순간 → 다 해봤지만 → 알게 된 계기 · 상담
 *       → 정책자금이라 가능했던 것 → 지금 달라진 삶 → 다른 대표님께 한마디(무료 확인)
 * 숫자(금액 · 기간 · 금리) · 업종 · 계기는 사례 원문에 있는 것만. 화면에 "실제 상담 사례 재구성" 표기
 */
export const REVIEW_BEATS: Beat[] = [
  { key: 'r_hook', role: 'breaking', label: '결과 훅', sec: 5, screen: '태그 "실제 후기" + 업종 · 연차 + 2줄 큰 제목(어려움 → 기간 · 금액, 숫자 노랑) + "실제 상담 사례 재구성"',
    on: 'tag "실제 후기" · kicker "카페 7년차 대표" · headline "자금 압박 심했는데\\n3주 만에 2억" · emphasis ["3주","2억"] · sub "실제 상담 사례 재구성" · case_id',
    narr: '"자금 압박이 정말 심했는데, 3주 만에 2억 원을 받았어요."', cap: '3주 만에 2억', research: 'review.hook {struggle, duration, amount, who} — 사례 원문', fallback: '없음 — 반드시 사례에서' },
  { key: 'r_pain', role: 'quote', label: '겪은 어려움', sec: 6, screen: '인용 카드: 고객의 말 2~3줄 + — 누가',
    on: 'headline "유지비는 오르는데\\n매출은 떨어지고" · sub "— 카페 7년차 대표"',
    narr: '"카페를 하다 보니 나가는 돈은 계속 느는데, 불경기라 매출은 떨어지더라고요."', cap: '나가는 돈은 늘고 매출은 줄고', research: 'review.pain — 사례 story.pain · body', fallback: '사례 본문의 상황' },
  { key: 'r_worst', role: 'article', label: '가장 힘든 순간', sec: 5, screen: '어두운 기사 카드: 제목 2줄(세금 · 인건비 날짜 등 구체 장면) + 한 줄',
    on: 'kicker "그때는" · headline "세금 · 인건비 날짜가\\n다가올 때마다" · sub "잠 못 드는 밤이 이어졌습니다"',
    narr: '"세금이랑 인건비 낼 날만 다가오면, 정말 잠이 안 왔어요."', cap: '잠 못 드는 날의 연속', research: 'review.worst — 사례 story.worst', fallback: '사례 상황에서 가장 구체적인 장면 (새 사실 추가 금지)' },
  { key: 'r_tried', role: 'compare', label: '다 해봤지만', sec: 5, screen: '두 패널: 해 본 것(회색) ▼ 남은 것(빨강)',
    on: 'headline "할 수 있는 건 다 해봤지만" · items ["해 본 것|지인 · 카드론 · 은행 상담","남은 건|포기 직전"]',
    narr: '"주변에 빌릴 데는 다 빌렸고, 은행도 어렵다고 해서 포기 직전이었죠."', cap: '포기 직전이었습니다', research: 'review.tried — 사례 story.tried', fallback: '"혼자 알아봤지만 길이 안 보였다" 수준 (구체 행동 지어내기 금지)' },
  { key: 'r_turn', role: 'document', label: '알게 된 계기 · 상담', sec: 6, screen: '카드: 태그 "전환점" + 제목(계기) + items 2~3줄(상담에서 알게 된 것 · 형광펜)',
    on: 'tag "전환점" · headline "아는 대표님 추천으로\\n상담을 받아보니" · items ["몰랐던 예산이 생각보다 많았고","불경기라 지원 대상이 더 넓었습니다"] · emphasis ["몰랐던 예산"]',
    narr: '"아는 대표님이 한번 알아보라고 해서 상담을 받았는데, 제가 몰랐던 예산이 정말 많더라고요."', cap: '몰랐던 예산이 많았습니다', research: 'review.turn {trigger, learned[]} — 사례 story.trigger · discovery', fallback: '계기 모르면 "정책자금을 알아보다가" (추천 · 광고 지어내기 금지)' },
  { key: 'r_merit', role: 'stat', label: '정책자금이라 가능했던 것', sec: 5, screen: '큰 숫자(승인 금액) + 조건 한 줄(금리 · 기간) + 출처 "실제 사례"',
    on: 'kicker "운전자금 승인" · headline "은행보다 낮은 금리로" · value "2" · unit "억 원" · sub "연 2%대 · 5년 분할" · source "실제 상담 사례"',
    narr: '"은행에서는 어렵던 금액이, 훨씬 낮은 금리로 나왔어요."', cap: '더 큰 금액, 더 낮은 금리', research: 'review.merit {amount, rate, term, vs_bank} — 사례 amount · rate · story.merit', fallback: '금액만 (금리 모르면 금리 언급 금지)' },
  { key: 'r_after', role: 'points', label: '지금 달라진 것', sec: 5, screen: '번호 목록 2~3줄 (달라진 일상 · 매출 · 기회)',
    on: 'kicker "지금은" · headline "부담이 확 줄었습니다" · items ["인건비 걱정 없이 운영","새 메뉴 · 설비에 투자","다음 지원도 준비 중"]',
    narr: '"지금은 인건비 걱정 없이 운영하면서, 다음 지원까지 준비하고 있어요."', cap: '부담이 확 줄었습니다', research: 'review.after[] — 사례 story.after · 결과', fallback: '사례 결과 문장' },
  { key: 'r_close', role: 'apply', label: '다른 대표님께 한마디', sec: 5, screen: '마무리: 머리말 + 2줄 제목(한마디) + 흰 띠(내 조건 무료 확인) + 심사 안내',
    on: 'kicker "다른 대표님께" · headline "진작 알았으면\\n좋았을 텐데요" · cta "내 조건 무료 확인은 고정 댓글에" · sub "실제 사례 재구성 · 승인은 기관 심사로 결정"',
    narr: '"진작 알았으면 제 돈만 넣지는 않았을 거예요. 자금이 막혔다면 꼭 한번 살펴보세요."', cap: '꼭 한번 살펴보세요', research: 'review.close — 사례 story.words', fallback: '없음 — 반드시 마지막 · 보장 표현 금지' },
];
/**
 * ★ 경제 이슈 → 정책자금 9장면 (v65 · content_kind = 'issue') — 사장님들이 지금 궁금해하는 경제 · 사업 소식을 충분히 전하고,
 * 그 상황에서 쓸 수 있는 정책자금으로 자연스럽게 잇는 영상. 소식만 미끼로 쓰지 않음: 앞 절반은 소식 자체로 쓸모 있어야 함
 */
export const ISSUE_BEATS: Beat[] = [
  { key: 'n_hook', role: 'breaking', label: '지금 벌어진 일', sec: 5, screen: '태그 "이슈" + 2줄 큰 제목(숫자 강조) + 기간 · 대상',
    on: 'tag "이슈" · kicker "자영업 동향" · headline "문 닫는 가게가\\n다시 늘고 있습니다" · emphasis ["다시"] · sub "올해 상반기 기준" · source "통계 이름"',
    narr: '"요즘 동네에 빈 점포가 늘었다 싶으셨다면, 기분 탓이 아니에요."', cap: '빈 점포가 늘어난 이유', research: 'issue.hook {line, number, scope}', fallback: '없음 — 반드시 있어야 함' },
  { key: 'n_fact', role: 'stat', label: '숫자로 확인', sec: 5, screen: '큰 숫자 + 무엇의 숫자인지 + 기간 · 출처',
    on: 'kicker "폐업 사업자" · headline "1년 동안 문 닫은 곳" · value "" · unit "" · sub "전년보다 늘었습니다" · source "통계 기관 · 기준 시점"',
    narr: '"공식 통계를 보면 지난해보다 분명히 늘었습니다."', cap: '공식 통계로 보면', research: 'issue.fact {label, value, unit, compare, period, source, url}', fallback: '숫자가 없으면 기사 카드(article)로 발표 내용 요약' },
  { key: 'n_why', role: 'article', label: '왜 그런지', sec: 5, screen: '제목 2줄 + 이유 한 줄 + 출처',
    on: 'kicker "배경" · headline "매출보다 무서운 건\\n고정비였습니다" · sub "임대료 · 인건비 · 이자가 함께 올랐습니다" · source ""',
    narr: '"매출이 준 것도 있지만, 줄지 않는 월세랑 이자가 더 컸어요."', cap: '줄지 않는 돈이 문제', research: 'issue.why {title, summary, source}', fallback: '발표 자료의 원인 설명' },
  { key: 'n_you', role: 'points', label: '내 사업에는', sec: 5, screen: '내 가게가 해당되는지 볼 신호 2~3줄',
    on: 'kicker "내 가게는" · headline "이 신호가 있다면" · items ["매출은 그대로인데 잔고가 준다","이자가 월세만큼 나간다"]',
    narr: '"매출은 비슷한데 통장 잔고가 계속 준다면, 같은 흐름에 들어온 거예요."', cap: '잔고가 먼저 말해줍니다', research: 'issue.signals[2~3]', fallback: '이유(issue.why)를 사장님 상황으로 바꿔 말하기' },
  { key: 'n_turn', role: 'compare', label: '다른 선택', sec: 5, screen: '두 칸: 흔한 대응 → 먼저 볼 것',
    on: 'headline "급할 때 먼저 찾는 돈" · items ["흔한 선택|카드론 · 현금서비스","먼저 볼 것|정책자금"]',
    narr: '"이때 카드론부터 찾기 쉬운데, 순서를 바꾸면 이자가 달라집니다."', cap: '순서를 바꾸면 달라져요', research: 'issue.turn {common, better, why}', fallback: '일반 원칙만 — 숫자 비교 금지' },
  { key: 'n_fund', role: 'document', label: '연결되는 정책자금', sec: 5, screen: '자금 이름 + 어떤 상황에 쓰는지 2~3줄 + 출처',
    on: 'tag "정책자금" · headline "경영이 어려울 때\\n쓰는 자금" · items ["대상: 매출이 줄어든 소상공인","용도: 재료비 · 인건비 · 임대료"] · emphasis ["대상"] · source "기관 안내"',
    narr: '"정부도 이런 상황을 위한 자금을 따로 두고 있어요. 월세나 재료비에도 쓸 수 있고요."', cap: '이런 상황을 위한 자금', research: 'issue.fund {name, agency, for_what[], status, url}', fallback: '없음 — 공식 안내가 확인된 자금만' },
  { key: 'n_cond', role: 'document', label: '되는 조건', sec: 5, screen: '확인할 조건 2~3줄',
    on: 'tag "조건" · headline "먼저 볼 조건" · items ["업종: 제외 업종인지","체납: 남은 세금이 있는지"] · source ""',
    narr: '"다만 체납이 있거나 제외 업종이면 막히니까, 이 두 가지부터 보세요."', cap: '체납과 업종부터', research: 'issue.conditions[2~3]', fallback: '기관의 공통 제외 기준' },
  { key: 'n_step', role: 'timeline', label: '지금 할 일', sec: 4, screen: '순서 2~3줄',
    on: 'headline "이번 주에 할 일" · items ["오늘|체납 확인","이번 주|매출 자료 정리","그다음|맞는 자금 찾기"]',
    narr: '"오늘은 체납만 확인하고, 이번 주에 매출 자료를 모아 두면 됩니다."', cap: '오늘은 체납 확인부터', research: 'issue.steps[2~3] {when, what}', fallback: '조건 확인 → 자료 정리 → 자금 선택' },
  { key: 'n_check', role: 'apply', label: '내 조건으로 확인', sec: 4, screen: '마무리: 2줄 제목 + 안내 + 심사 안내',
    on: 'kicker "무료 자금 진단" · headline "버티기 전에\\n확인부터" · cta "고정 댓글에서 내 조건 확인" · sub "상담은 무료 · 승인은 기관 심사로 결정"',
    narr: '"내 가게가 되는지는 고정 댓글에서 확인할 수 있어요. 버티기 전에 먼저 보세요."', cap: '버티기 전에 확인부터', research: '—', fallback: '없음 — 반드시 마지막' },
];
export const TIP_KEYS = TIP_BEATS.map((b) => b.key);
export const ISSUE_KEYS = ISSUE_BEATS.map((b) => b.key);
export const INFO_KEYS = INFO_BEATS.map((b) => b.key);
export const REVIEW_KEYS = REVIEW_BEATS.map((b) => b.key);
export const BEAT_KEYS = BRIEFING_BEATS.map((b) => b.key);
const ALL_BEATS = [...BRIEFING_BEATS, ...TIP_BEATS, ...INFO_BEATS, ...REVIEW_BEATS, ...ISSUE_BEATS];
export const beatOf = (k?: string | null) => ALL_BEATS.find((b) => b.key === k);
export const isTipKind = (kind?: string | null) => kind === 'tip';
export const isInfoKind = (kind?: string | null) => kind === 'info';
export const isReviewKind = (kind?: string | null) => kind === 'review';
/** 영상 흐름 종류 — 브리핑(신청 유도) · 팁 · 정보(신청 유도 없음) */
export type FlowKind = 'briefing' | 'tip' | 'issue' | 'info' | 'review';
export const flowKind = (kind?: string | null): FlowKind => (kind === 'tip' ? 'tip' : kind === 'issue' ? 'issue' : kind === 'info' ? 'info' : kind === 'review' ? 'review' : 'briefing');
export const FLOW_META: Record<FlowKind, { beats: Beat[]; keys: string[]; setting: string; title: string; label: string }> = {
  briefing: { beats: BRIEFING_BEATS, keys: BEAT_KEYS, setting: 'news_flow_order', title: '정책자금 브리핑', label: '공고 브리핑 (신청 유도)' },
  tip: { beats: TIP_BEATS, keys: TIP_KEYS, setting: 'tip_flow_order', title: '정책자금 팁', label: '팁 영상' },
  issue: { beats: ISSUE_BEATS, keys: ISSUE_KEYS, setting: 'issue_flow_order', title: '경제 이슈 → 정책자금', label: '경제 이슈 (소식 → 정책자금 연결)' },
  info: { beats: INFO_BEATS, keys: INFO_KEYS, setting: 'info_flow_order', title: '정책자금 정보 · 체크', label: '정보 · 체크 (신청 유도 없음)' },
  review: { beats: REVIEW_BEATS, keys: REVIEW_KEYS, setting: 'review_flow_order', title: '정책자금 고객 후기', label: '고객 후기 (실제 사례 · 신청 유도)' },
};
export const beatsFor = (kind?: string | null) => FLOW_META[flowKind(kind)].beats;
export const beatKeysFor = (kind?: string | null) => FLOW_META[flowKind(kind)].keys;
/** 그 종류에 쓸 수 있는 순서인지 (그 종류 장면 키 · 첫/마지막 고정 · 최소 5장면) */
export function validOrder(order: any, kind?: string | null): order is string[] {
  const keys = FLOW_META[flowKind(kind)].keys;
  return Array.isArray(order) && order.length >= 5 && order.every((k) => keys.includes(k)) && new Set(order).size === order.length
    && order[0] === keys[0] && order[order.length - 1] === keys[keys.length - 1];
}
/** 기획이 장면 순서를 고를 수 있는지 — 사람이 순서를 정하지 않았고, 설정에서 순서를 고정하지 않았을 때 */
export function freeFlow(s: any, kind?: string | null, c?: any): boolean {
  const fk = flowKind(kind);
  if (s?.flow_fixed === true) return false;
  if (validOrder(c?.editorial?.flow_order, kind)) return false;
  const set = s?.[FLOW_META[fk].setting];
  return !validOrder(set, kind) || set.join() === FLOW_META[fk].keys.join();
}
/** 기획이 골랐어도 빠지면 안 되는 장면 */
export const MUST_BEATS: Record<FlowKind, string[]> = {
  briefing: ['hook', 'eligibility', 'schedule', 'check'], tip: ['t_hook', 't_check'], issue: ['n_hook', 'n_fact', 'n_fund', 'n_check'], info: ['i_hook', 'i_save'], review: ['r_hook', 'r_turn', 'r_merit', 'r_close'],
};
export const goodFlow = (order: any, kind?: string | null): order is string[] => validOrder(order, kind) && order.length >= 6 && MUST_BEATS[flowKind(kind)].every((k) => order.includes(k));

/** 같은 내용을 다른 화면 종류로 보여 줄 수 있는 장면 (없으면 표의 role 만) */
export const ALT_ROLES: Record<string, string[]> = {
  core: ['stat', 'compare'], eligibility: ['points'], rate: ['stat', 'document'], diff: ['article'],
  t_why: ['compare', 'stat'], t_tip1: ['compare', 'points', 'stat', 'timeline', 'article'], t_tip2: ['compare', 'points', 'stat', 'timeline', 'article'], t_tip3: ['compare', 'points', 'stat', 'timeline', 'article'], t_mistake: ['article'], t_sum: ['document'],
  n_fact: ['article', 'compare'], n_why: ['compare', 'points'], n_you: ['document', 'article'], n_turn: ['article'], n_fund: ['points', 'stat'], n_cond: ['points'], n_step: ['points'],
  i_why: ['compare', 'stat'], i_check1: ['compare', 'points', 'stat'], i_check2: ['compare', 'points', 'stat'], i_check3: ['compare', 'points', 'stat'], i_myth: ['article'], i_steps: ['points'], i_sum: ['document'],
  r_worst: ['quote'], r_tried: ['article'], r_turn: ['article'], r_after: ['article'],
};
/** 고른 화면 종류가 그 장면에 허용되고 필요한 글이 다 있으면 그대로, 아니면 표의 role */
export function fitRole(beat: string, role: any, screen: any): string {
  const b = beatOf(beat);
  if (!b) return role;
  const can = (r: string) => {
    const it = (Array.isArray(screen?.items) ? screen.items : []).filter(Boolean).map(String);
    const pair = it.filter((x: string) => /\|/.test(x)).length;
    if (r === 'stat') return /\d/.test(String(screen?.value || ''));
    if (r === 'compare') return it.length === 2 && pair === 2;
    if (r === 'timeline') return it.length >= 2 && pair === it.length;
    if (r === 'points' || r === 'document') return it.length >= 2 && pair === 0;
    return !!screen?.headline;
  };
  if (role !== b.role && (ALT_ROLES[beat] || []).includes(role) && can(role)) return role;
  // 표의 role 이 숫자 장면인데 숫자가 없으면 기사 카드로
  if (b.role === 'stat' && !can('stat') && (ALT_ROLES[beat] || []).includes('article') && screen?.headline) return 'article';
  return b.role;
}

/** 장면 순서: 이 콘텐츠에서 정한 구성(작업대 › 기획 › 영상 구성) → 설정의 종류별 순서 → 기본 */
export const orderOf = (s: any, kind?: string | null, c?: any) => {
  const own = c?.editorial?.flow_order;
  if (validOrder(own, kind)) return own as string[];
  const set = s?.[FLOW_META[flowKind(kind)].setting] as string[] | undefined;
  // v65 설정에서 순서를 따로 정하지 않았으면, 기획이 인기 영상 흐름을 보고 고른 순서
  if (freeFlow(s, kind, c) && goodFlow(c?.plan?.flow_order, kind)) return c.plan.flow_order as string[];
  return set;
};
export const DEFAULT_FLOW_ORDER = BEAT_KEYS;
/** 설정 순서(그 종류의 장면 키 · 첫/마지막 고정 · 최소 5장면)만 사용, 아니면 기본 9장면 */
export function flowOrder(order?: string[] | null, kind?: string | null): string[] {
  const keys = FLOW_META[flowKind(kind)].keys;
  const o = Array.isArray(order) ? order.filter((k, i) => keys.includes(k) && order.indexOf(k) === i) : [];
  if (o.length < 5 || o[0] !== keys[0] || o[o.length - 1] !== keys[keys.length - 1]) return keys;
  return o;
}

/** 설정 순서 → "N장면(핵심·장점 → … → 내 조건 확인)" — 프롬프트 공용 (장면을 빼거나 더하면 그대로 따라감) */
export function flowSummary(order?: string[] | null, kind?: string | null) {
  const keys = flowOrder(order, kind);
  return `${keys.length}장면(${keys.map((k) => beatOf(k)?.label || k).join(' → ')})`;
}
/** 장면 수에 맞춘 내레이션 글자 범위 (9장면 = 230~290자 · 공백 제외) */
export function charRange(n: number) {
  const r = n / 9;
  return { lo: Math.round(230 * r), hi: Math.round(290 * r), sec: Math.round(40 * r) };
}

const RULES: Record<FlowKind, string[]> = {
  briefing: [
    '첫 장면(hook)은 결과값이 바로 "핵심과 장점"이 되게: 대상 호명 + 최대 금액(또는 가장 큰 혜택) 숫자. 인사 · 서론 금지',
    '없는 사실을 지어내지 않습니다 — 숫자 · 기관 · 날짜 · 금리는 조사 산출물에 있는 것만. 후기는 등록된 실제 사례(case_id)만, 없으면 기관 인용',
    '장면마다 메시지 하나 · 숫자는 한 장면에 하나(한도 장면 제외)',
    '말투: 방송 뉴스 브리핑체 — 경제부 기자 리포트처럼 "~습니다/~입니다" 평서문, 주어 → 사실 → 숫자 순으로 짧게. "~요/~죠" 구어체 · AI 상투어 · 번역투 · 감탄 · 과장 금지, "대표님" 호명은 첫 장면 한 번',
  ],
  tip: [
    '첫 장면은 결과가 바로 보이게: "무엇을 알면 무엇을 피하는지/얻는지" + 숫자(3가지 · 3개월 등). 인사 · 서론 금지',
    '팁은 구체적 행동 하나씩 (제목 = 행동, items = 근거 · 방법). 일반론 · 뻔한 말 금지. 근거(기관 안내 · 공고 기준)는 조사에 있는 것만',
    '특정 공고의 마감 · 한도를 단정하지 않습니다 (팁 영상은 언제 봐도 맞는 내용). 숫자는 조사 근거가 있을 때만',
    '말투: 현장을 잘 아는 사람이 알려 주듯 ("~예요 · ~거든요 · ~습니다" 섞어서). "첫째 · 둘째"로 나열하지 말고 앞 장면을 받아 이어 말하기',
  ],
  issue: [
    '★ 경제 · 사업 소식에서 정책자금으로 잇는 영상입니다. 앞 절반은 소식 자체로 쓸모 있게(무슨 일 · 얼마나 · 왜 · 내 사업에는), 뒤 절반에서 그 상황에 맞는 자금으로 이어집니다. 소식을 미끼로만 쓰지 않습니다',
    '연결은 한 문장으로 설명돼야 합니다: "이 일 때문에 → 사장님에게 이런 돈이 필요해지고 → 이 자금이 그 용도다". 이 문장이 억지스러우면 다른 자금을 고릅니다',
    '통계는 공식 발표의 숫자 · 기간 · 기관 그대로. 비교 기준(전년 · 전월)과 기준 시점을 함께. 오래된 숫자를 지금 일처럼 말하지 않습니다',
    '겁주기 · 과장 금지: "망합니다 · 줄도산 · 큰일" 대신 사실과 할 일. 정책자금이 그 문제를 없애 준다고 말하지 않습니다. 정치적 평가 · 책임 공방은 다루지 않습니다',
    '말투: 소식을 잘 아는 사람이 알려 주듯 ("~예요 · ~거든요 · ~습니다" 섞어서), 통계 장면은 "~습니다"로 단단하게',
  ],
  info: [
    '★ 정보 영상입니다 — 신청 · 상담 · 진단을 권하지 않습니다. "신청하세요 · 지금 확인하세요 · 무료 진단 · 마감 임박 · 서두르세요" 같은 유도 표현 금지',
    '첫 장면은 질문 또는 "알아둘 것 N가지"로 궁금하게: 대상 + 숫자(3가지 등). 겁주기 · 손해 강조 · 과장 금지, 인사 · 서론 금지',
    '체크 장면은 확인할 기준 하나씩 (제목 = 확인할 것, items = 기준 · 예외). 기관 기준 · 공식 안내에 있는 것만, 숫자는 근거가 있을 때만',
    '특정 공고 홍보가 아니라 언제 봐도 맞는 정보 · 제도 설명. 마감 · 한도를 단정하지 않습니다',
    '마지막 장면은 "저장 · 공유 · 정보글 전체 보기"로 차분하게 마무리 (구독 · 저장 권유까지만)',
    '말투: 헷갈리는 것을 풀어 주듯 차분하게 ("~예요 · ~습니다" 섞어서). 감탄 · 과장 · 재촉 금지, "첫째 · 둘째" 나열 금지',
  ],
  review: [
    '★ 고객 후기 영상입니다 — 등록된 실제 사례(case_id) 한 건의 이야기를 그 대표님 1인칭으로 들려줍니다. 사례가 없으면 만들지 않습니다',
    '흐름이 곧 이야기: 결과(얼마나 빨리 · 얼마) → 겪은 어려움 → 가장 힘든 순간 → 다 해봤지만 → 알게 된 계기 · 상담 → 정책자금이라 가능했던 것 → 지금 달라진 삶 → 다른 대표님께 한마디',
    '숫자(금액 · 기간 · 금리) · 업종 · 연차 · 계기(지인 추천 · 광고) · 해 본 것은 사례 원문(조사 review)에 있는 것만. 없는 사건 · 사람 · 숫자를 만들지 않습니다. 감정 표현(막막했다 · 잠이 안 왔다)은 사례 상황 안에서만',
    '정책자금 장점은 사실로: 사례의 금액 · 금리 · 기간 + 일반 원칙(정부 예산 융자라 시중보다 금리가 낮은 편). "절대 · 무조건 · 누구나" 금지, 승인 보장 금지',
    '첫 장면과 마지막 장면 화면에 "실제 상담 사례 재구성" 표기 (sub). 실명 · 상호 금지',
    '말투: 대표님이 친구에게 털어놓듯 자연스러운 구어 1인칭 "~했어요 · ~더라고요 · ~였죠" 중심, 문장 짧게. 뉴스 브리핑체 · 광고 멘트 금지',
    '마지막 장면만 행동 제안: "자금이 막혔다면 한번 살펴보세요 · 내 조건 무료 확인은 고정 댓글에" — 재촉 · 마감 압박 금지',
  ],
};
const INTRO: Record<FlowKind, string> = {
  briefing: '',
  tip: ' (공고 브리핑이 아니라 "알아두면 돈 되는 팁" 영상 · 랜딩 없이 정보글로 연결)',
  issue: ' (사장님들이 지금 궁금해하는 경제 · 사업 소식 → 그 상황에 맞는 정책자금 · 랜딩 없이 정보글로 연결)',
  info: ' (신청 유도가 아닌 정보 · 체크리스트 영상 · 랜딩 없이 정보글로 연결 · 끝은 저장 · 공유)',
  review: ' (등록된 실제 사례를 고객 1인칭 이야기로 · 랜딩 없이 후기 정보글(끝에 무료 확인 신청폼)로 연결)',
};

/** 운영자가 정한 순서(설정 > 장면 순서)를 반영한 장면 지침 — 기획 · 대사 공용 · 종류(브리핑 · 팁 · 정보)별 */
export function newsFlow(order?: string[] | null, kind?: string | null, free = false) {
  const fk = flowKind(kind);
  const meta = FLOW_META[fk];
  const keys = flowOrder(order, kind);
  const custom = keys.join() !== meta.keys.join();
  const rows = keys.map((k, i) => { const b = beatOf(k)!; return `| ${i + 1} | ${b.key} | ${b.role} | ${b.label} | ${b.screen} | ${b.narr} | ${b.cap} |`; }).join('\n');
  const ons = keys.map((k, i) => { const b = beatOf(k)!; return `${i + 1}. ${b.key}(${b.role}) — on_screen 예: ${b.on}\n   근거: ${b.research} · 근거가 없을 때: ${b.fallback}`; }).join('\n');
  return `★ ${meta.title} ${keys.length}장면 — ${free ? '아래는 쓸 수 있는 장면 목록(기본 순서)입니다. 순서는 주제와 인기 영상 흐름에 맞게 고릅니다' : '이 순서 · 이 구성 그대로 만듭니다'}${INTRO[fk]}${custom ? ' (운영자가 설정에서 정한 순서)' : ''}.
흐름: ${keys.map((k) => beatOf(k)!.label).join(' → ')}${keys.length !== meta.keys.length ? ` (운영자가 ${keys.length}장면으로 정함 — 빠진 장면은 만들지 않습니다)` : ''}
| 순서 | beat | role | 내용 | 화면 | 내레이션 예 (톤 참고용 · 사실은 조사 기준) | 하단 자막 예 |
|---|---|---|---|---|---|---|
${rows}

장면별 화면 글(on_screen) 예시와 근거:
${ons}

규칙:
${free ? `- 장면은 위 목록에서 7~${keys.length}개를 골라 배치합니다. 첫 장면 ${keys[0]} 과 마지막 장면 ${keys[keys.length - 1]} 은 고정, 가운데는 순서를 바꾸거나 뺄 수 있습니다 (꼭 있어야 하는 장면: ${MUST_BEATS[fk].join(', ')}). 늘 같은 순서로 쓰지 말고, 이 주제에서 가장 궁금한 것이 늦게 풀리도록 짭니다. 고른 beat 순서를 flow_order 에 적고 structure 도 같은 순서로. id 는 s1 부터\n- 화면 종류(role)는 표가 기본이고, 내용이 더 잘 보이면 바꿀 수 있습니다: ${keys.filter((k) => ALT_ROLES[k]).map((k) => `${k} → ${ALT_ROLES[k].join('/')}`).join(' · ')}. 바꾸면 그 role 의 칸을 채웁니다(compare · timeline 은 "라벨|내용", stat 은 value 숫자). 연달아 같은 role 을 쓰지 않습니다` : `- 장면 수 = ${keys.length}개, id 는 s1~s${keys.length}, 각 장면에 beat 와 role 을 위 표 그대로. 순서를 바꾸거나 장면을 빼지 않습니다 (근거가 없으면 '근거가 없을 때' 방식으로 채움)`}
${RULES[fk].map((r) => `- ${r}`).join('\n')}
- 하단 자막(captions): 장면당 정확히 1줄, 20자 이내, 뉴스 자막처럼 (위 '하단 자막 예' 톤)
- 화면 제목(headline)은 한 줄 11자 안팎 · 최대 2줄(\\n) — 자막과 같은 문장을 반복하지 말고 화면은 핵심 단어 · 숫자`;
}
export const NEWS_FLOW = newsFlow();
/** 레이아웃 → 뉴스 role (편집기에서 옮긴 순서를 role 순서로 바꿀 때) */
export const LAYOUT_ROLE: Record<string, string> = Object.fromEntries(Object.entries(NEWS_ROLE_LAYOUT).map(([r, l]) => [l, r]));

export const LAYER_GUIDE = `모션그래픽 레이어 (scenes[].layers — 레이아웃 위에 얹는 그래픽. 꼭 필요한 장면에만 0~4개):
좌표: 1080×1920 세로 화면 기준 px. x,y = 왼쪽 위 (anchor "tc" 가로 가운데, "center" 정중앙).
안전 영역: y 290~1360 (위는 채널 표시·날짜, 1400 아래는 자막과 쇼츠 버튼), x 72~984.
type: text(글) · tag(색 띠 글자: 속보·단독) · box(사각형) · line(선, w·h) · highlight(형광펜 띠) · counter(숫자 카운트업: value·from·prefix·suffix·decimals) · bar(막대 그래프: value 0~100, w·h) · image(src URL) · emoji(쓰지 말 것)
style: { font, size(px), weight(100~900), color, bg, radius, align, letterSpacing(em), lineHeight, border, borderColor, opacity, shadow, padX, padY, rotate, track(bar 바탕) }
in/out: { preset, at(초, 장면 시작 기준 · out 은 음수면 끝에서), dur(초), ease(out|in|inOut|linear|back|expo) }
preset: fade · slideUp · slideDown · slideLeft · slideRight · scale · pop · wipeRight · wipeLeft · wipeDown · wipeUp · blurIn · typewriter · countUp(counter) · grow(bar·line·highlight)
keys: [{ t(초), x, y, scale, rotate, opacity }] 시간별 키프레임 (카메라 밀기·이동) · loop: none|pulse|float|blink · z: 0 이하면 레이아웃 뒤, 1 이상이면 앞
타이밍: 레이아웃 글자가 0~0.8초에 들어오므로 레이어는 0.6초 이후 · 장면 길이를 넘기지 말 것 · 언론사 톤은 wipe·slide·countUp 위주, pop·blink 는 거의 쓰지 않음.
예) 숫자 강조 밑줄: { "id":"u1","type":"line","x":72,"y":1080,"w":420,"h":10,"style":{"bg":"#D6282E"},"in":{"preset":"grow","at":0.8,"dur":0.4} }
예) 증가율 카운터: { "id":"c1","type":"counter","value":12,"suffix":"%↑","x":72,"y":1180,"style":{"size":96,"weight":800,"color":"#FFD54A"},"in":{"preset":"countUp","at":0.9,"dur":0.8} }
예) 막대 비교: { "id":"b1","type":"bar","value":80,"x":72,"y":1200,"w":900,"h":26,"style":{"bg":"#2B6CDF"},"in":{"preset":"grow","at":0.8,"dur":0.7} }`;

export function styleBlock(name: string, st: StyleSpec) {
  return `적용 스타일: "${name}"${st.notes ? ` — ${st.notes}` : ''}
템플릿 ${st.template} · 색 ${JSON.stringify(st.theme)} · 폰트 제목 ${st.fonts.title}(${st.fonts.titleWeight}) 본문 ${st.fonts.body}(${st.fonts.bodyWeight}) 숫자 ${st.fonts.number}
모션 성향: ${st.motion?.intensity || 'low'}${st.motion?.presets?.length ? ` · 자주 쓰는 효과 ${st.motion.presets.join(', ')}` : ''}${st.motion?.notes ? ` · ${st.motion.notes}` : ''}
${st.layouts?.length ? `자주 쓰는 레이아웃: ${st.layouts.join(', ')}\n` : ''}${st.rules?.length ? `스타일 규칙:\n${st.rules.map((r) => `- ${r}`).join('\n')}` : ''}
(색·폰트·자막·화면 장식은 공장이 이 스타일로 고정합니다. 당신은 장면 구성·문구·레이어만 설계합니다. 레이어 색도 이 색 안에서.)`;
}

/** 캡처·영상 프레임 → 스타일 추출 지시문 */
export const STYLE_SYSTEM = `당신은 방송·언론사 모션그래픽 아트디렉터입니다. 숏폼 화면 캡처를 보고, 같은 느낌의 영상을 우리 렌더러로 다시 만들 수 있게 디자인 규격(JSON)을 뽑습니다.
색은 화면에서 실제로 보이는 색을 #RRGGBB 로. 폰트는 화면 글자의 생김새(고딕/명조, 굵기, 자폭)를 보고 아래 목록에서 가장 가까운 것을 고릅니다.
쓸 수 있는 폰트: ${VIDEO_FONTS.map((f) => `${f.name}(${f.kind}, 굵기 ${f.weights.length > 1 ? `${f.weights[0]}~${f.weights[f.weights.length - 1]}` : f.weights[0]})`).join(' · ')}
반드시 JSON 하나만 출력합니다.`;

export function stylePrompt(hint?: string) {
  return `첨부한 캡처(같은 채널 또는 원하는 느낌)를 분석해 아래 스키마로 디자인 규격을 만드세요.${hint ? `\n운영자 메모: ${hint}` : ''}
- template: 공식·뉴스·정보형이면 "news", 예능·밈형이면 "classic"
- theme: bg(바탕 위)·bg2(바탕 아래, 그라데이션 없으면 bg 와 같게)·accent(브랜드·강조 면 색)·text(바탕 위 글자)·sub(보조 글자)·surface(카드 바탕)·ink(카드 위 글자)·alert(속보·경고 빨강 계열)·line(구분선, rgba 가능)
- fonts: title·body·caption·number (목록 이름 그대로) + titleWeight·bodyWeight·numberWeight (100~900)
- caption: 자막 모양 — box("none" 글자만+외곽선 | "box" 글자 크기 박스 | "bar" 가로 띠 | "lower" 라벨+띠 하단 자막), bg, bgOpacity(0~1), color, highlight(강조 단어 색), font, size(1080 폭 기준 px, 보통 44~72), weight, align(left|center|right), anim(none|fade|pop|slide|wipe|word|karaoke), label(라벨 문구, 없으면 ""), labelBg, accentBar(띠 왼쪽 색 막대 여부), stroke(외곽선 px), shadow, maxWidth(화면 폭 %), bottom(1920 기준 아래에서 px), padX, padY, radius, lineHeight, letterSpacing(em)
- chrome: brand(채널 표시), date(날짜), progress(진행선), backdrop(배경 장식), grid(격자), ticker(하단/상단 흐르는 띠), tickerLabel, source(출처 표기)
- motion: intensity(low|mid|high), presets(자주 보이는 효과: fade, slideUp, wipeRight, countUp, pop …), notes
- layouts: 이 스타일에 어울리는 레이아웃 순서 (breaking, headline, stat, list, compare, quote, document, timeline, cta)
- rules: 이 느낌을 지키는 규칙 4~8개 (예: "제목은 왼쪽 정렬 2줄", "강조는 노랑 한 단어", "이모지 없음")
- notes: 이 스타일을 한 줄로
JSON: { "template": "news", "theme": {…}, "fonts": {…}, "scale": { "title": 1, "body": 1, "caption": 1 }, "caption": {…}, "chrome": {…}, "motion": {…}, "layouts": [], "rules": [], "notes": "", "name": "스타일 이름 제안" }`;
}

export function motionPrompt(o: { scene: any; narration: string; durationSec: number; design: any; styleName: string; style: StyleSpec; instruction: string }) {
  return `편집 중인 장면에 모션그래픽 레이어를 설계합니다.
운영자 요청: ${o.instruction || '이 장면을 더 언론사답게, 핵심 숫자·단어가 눈에 들어오도록 레이어를 설계해 주세요.'}

장면 (길이 약 ${o.durationSec.toFixed(1)}초): ${JSON.stringify({ layout: o.scene.layout, kicker: o.scene.kicker, tag: o.scene.tag, headline: o.scene.headline, sub: o.scene.sub, items: o.scene.items, value: o.scene.value, unit: o.scene.unit, source: o.scene.source })}
대사: ${o.narration}
지금 레이어: ${JSON.stringify(o.scene.layers || [])}

${styleBlock(o.styleName, o.style)}

${NEWS_LAYOUT_GUIDE}

${LAYER_GUIDE}

레이아웃이 그리는 글자와 겹치지 않게 빈 자리를 쓰거나, 레이아웃 없이 레이어로만 장면을 짜려면 hideLayout: true 로 하고 모든 글자를 레이어로 만드세요.
JSON: { "layers": [ … ], "hideLayout": false, "note": "무엇을 어떻게 움직이는지 한두 문장" }`;
}
export const FONT_LIST_TEXT = FONT_NAMES.join(', ');
