/**
 * 조사 대상 범위 (v64) — 연매출 4억 이상 사업자만이 아니라 예비창업자 · 스타트업 · 소상공인까지 모든 사업자.
 * 설정 research_scope: 'all'(기본 · 모든 사업자, 대상군을 돌아가며) | 'target'(설정 타깃에 맞는 공고 위주 — 예전 방식)
 * 조사 산출물에 audience(대상군 키)를 남겨, 최근 14일 동안 덜 다룬 대상군부터 고르게 함.
 */
import type { Settings } from './types';

export type Audience = { key: string; label: string; who: string; funds: string; sources: string; hook: string };

export const AUDIENCES: Audience[] = [
  { key: 'startup', label: '예비 · 초기 창업자 (스타트업)', who: '예비창업자 · 업력 7년 미만 창업기업 · 매출이 없거나 적어도 됨',
    funds: '창업기반지원자금 · 청년전용창업자금 · 예비/초기/도약 창업패키지 · 창업 보증 · 지자체 창업 지원금',
    sources: 'K-Startup(k-startup.go.kr · 창업진흥원), 중진공 창업기반지원자금, 기술보증기금 · 신용보증기금 창업 보증, 지자체 창업지원센터', hook: '업력 3년 이내 창업기업 대표님' },
  { key: 'small', label: '소상공인', who: '상시 근로자 5인 미만(제조 · 건설 · 운수 등 10인 미만) · 매출 규모 무관',
    funds: '소상공인 정책자금(일반경영 · 성장기반 · 대환) · 지역신용보증재단 특례보증 · 지자체 이차보전',
    sources: '소상공인시장진흥공단(ols.semas.or.kr), 지역신용보증재단, 소상공인24, 지자체 소상공인 자금 공고', hook: '매출이 줄어든 소상공인 대표님' },
  { key: 'sme', label: '중소기업 (성장 · 운영)', who: '연매출 수억~수십억 중소기업 · 운전 · 시설 · 대환 자금이 필요한 곳',
    funds: '중진공 신시장진출 · 혁신성장 · 긴급경영안정 · 신성장기반자금 · 신보 · 기보 보증',
    sources: '중소벤처기업진흥공단(kosmes.or.kr), 신용보증기금, 기술보증기금, 기업마당(bizinfo.go.kr)', hook: '연매출 10억 중소기업 대표님' },
  { key: 'tech', label: '제조 · 기술 · 수출기업', who: '제조업 · 기술 · R&D · 스마트공장 · 수출 기업',
    funds: '스마트공장 · 시설자금 · 기술보증 · R&D 과제 · 수출 바우처 · 무역보험',
    sources: '스마트제조혁신추진단, 기술보증기금, 중진공 시설자금, 한국무역보험공사, 수출바우처(exportvoucher.com)', hook: '설비를 바꿔야 하는 제조업 대표님' },
  { key: 'special', label: '청년 · 여성 · 재창업 · 장애인 기업', who: '만 39세 이하 청년 · 여성 · 장애인 기업 · 재도전(재창업) 사업자',
    funds: '청년전용창업자금 · 재도전성공패키지 · 재창업자금 · 여성 · 장애인 기업 전용 자금 · 우대 금리',
    sources: '중진공 재창업자금 · 청년전용창업자금, 창업진흥원, 여성기업종합지원센터, 장애인기업종합지원센터', hook: '재창업을 준비하는 대표님' },
];
export const AUDIENCE_KEYS = AUDIENCES.map((a) => a.key);
export const audienceOf = (k?: string | null) => AUDIENCES.find((a) => a.key === k) || null;

/** 'all'(기본) 이면 모든 사업자 대상 */
export const scopeAll = (s: Settings) => !((s as any).research_target_only === true || (s as any).research_scope === 'target');

/** 시스템 프롬프트의 "타깃" 줄 */
export function targetLine(s: Settings): string {
  if (!scopeAll(s)) return `타깃: ${s.target}.`;
  return `시청 대상: 정책자금이 필요한 모든 사업자 — 예비창업자 · 스타트업 · 소상공인 · 중소기업 · 제조/수출기업 (영상마다 그 공고의 대상에게 말합니다). 설정 타깃(${s.target || '미정'})은 여러 대상군 중 하나일 뿐, 매출 규모로 거르지 않습니다.`;
}

/** 최근에 덜 다룬 대상군 순서 */
export function audienceOrder(recent: (string | null | undefined)[]): Audience[] {
  const n = (k: string) => recent.filter((x) => x === k).length;
  return [...AUDIENCES].sort((a, b) => n(a.key) - n(b.key) || AUDIENCE_KEYS.indexOf(a.key) - AUDIENCE_KEYS.indexOf(b.key));
}

/** 조사 프롬프트에 넣는 대상 범위 블록 */
export function audienceBlock(s: Settings, recent: (string | null | undefined)[] = [], hint?: string | null): string {
  if (!scopeAll(s)) return `## 대상 범위
- 설정 타깃(${s.target})이 실제로 신청할 수 있는 공고 위주로 고릅니다.
- audience 에는 가장 가까운 대상군 키(${AUDIENCE_KEYS.join(' | ')})를 적습니다.`;
  const order = audienceOrder(recent);
  const cnt = AUDIENCE_KEYS.map((k) => `${audienceOf(k)!.label} ${recent.filter((x) => x === k).length}편`).join(' · ');
  return `## 대상 범위 — 모든 사업자 (매출 4억 이상에만 한정하지 않음)
스타트업 · 예비창업자 · 소상공인도 중요한 시청자입니다. 매출이 없거나 작아도 받을 수 있는 자금을 빠뜨리지 않습니다.
${order.map((a, i) => `${i + 1}. ${a.label} (${a.key}) — 대상: ${a.who} · 자금 예: ${a.funds} · 우선 출처: ${a.sources}`).join('\n')}
- 최근 14일 대상군별 편수: ${cnt}
- ${hint ? `편성 슬롯의 대상 "${hint}"에 맞는 대상군을 우선합니다.` : `지정 대상이 없으면 위 순서(최근에 덜 다룬 대상군)부터 시의성 있는 공고를 찾습니다.`} candidates 3개는 가능하면 서로 다른 대상군에서 고릅니다.
- 대상 요건(업력 · 매출 · 근로자 수 · 나이)은 공고 원문 그대로 적고, 영상 훅의 대상 호명도 그 공고 대상으로 합니다 (스타트업 공고에 "연매출 5억 이상" 같은 표현 금지).
- audience 에는 고른 공고의 대상군 키(${AUDIENCE_KEYS.join(' | ')}) 하나를 적습니다.`;
}

/** 편성 슬롯 target(대상 분류) → 대상군 키 */
export function audienceFromSlot(t?: string | null): string | null {
  if (!t) return null;
  if (/창업|스타트업/.test(t)) return 'startup';
  if (/소상공인/.test(t)) return 'small';
  if (/제조|수출|기술/.test(t)) return 'tech';
  if (/청년|여성|재창업|장애/.test(t)) return 'special';
  if (/중소기업/.test(t)) return 'sme';
  return null;
}

/** 대상군 키 → 편성 분류(target) 값 (채널 학습용) */
export const AUDIENCE_TO_TARGET: Record<string, string> = { startup: '창업자', small: '소상공인', sme: '중소기업 전체', tech: '제조업', special: '청년·여성' };
