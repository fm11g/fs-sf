/** 광고 5버전 — 구매심리 요소 · 버전 검사 (순수 모듈) */
import type { AdSpec } from '@/worker/video/ad-core';

export type Psych = { key: string; name: string; how: string; guard: string };
export const PSYCH: Psych[] = [
  { key: 'self', name: '자기 관련성', how: '업종 · 상황을 좁혀 "내 얘기"로 느끼게 함', guard: '대상을 좁히되 자격이 확정된 것처럼 말하지 않음' },
  { key: 'loss', name: '손실 회피', how: '일정을 놓치거나 비교 없이 결정할 때 생기는 불편을 짚음', guard: '원본에 있는 날짜 · 사실로만. 겁주기 금지' },
  { key: 'anchor', name: '기준점 · 대비', how: '큰 숫자나 작년 수치를 먼저 보여 지금 정보를 판단하게 함', guard: '원본에 있는 숫자만. 전체 예산을 개인이 받는 한도처럼 말하지 않음' },
  { key: 'authority', name: '권위 · 근거', how: '발표 기관과 자료 출처를 앞에 두어 믿을 이유를 줌', guard: '광고주가 정부 · 공공기관인 것처럼 보이면 안 됨' },
  { key: 'curiosity', name: '궁금증', how: '대표가 속으로 하던 질문을 던지고 답을 영상 안에서 줌', guard: '낚시 금지. 질문의 답이 반드시 나와야 함' },
  { key: 'ease', name: '쉬운 첫걸음', how: '복잡한 일을 작은 행동 하나로 줄임', guard: '소요 시간 · 무료 여부는 원본에 있을 때만' },
  { key: 'risk', name: '위험 제거', how: '망설이는 이유 하나에 솔직하게 답함 (안 될 수도 있음을 인정)', guard: '승인 · 한도 · 금리 보장 금지' },
  { key: 'scarcity', name: '시기의 한정', how: '실제 접수 기간을 근거로 지금 볼 이유를 줌', guard: '근거 없는 선착순 · 마감 임박 금지' },
  { key: 'future', name: '미래 장면', how: '자금 문제가 정리된 뒤 할 수 있는 일을 한 컷으로 그림', guard: '"~할 수 있다면" 같은 가정으로. 결과 보장 금지' },
  { key: 'identity', name: '정체성', how: '미리 준비하는 대표라는 모습에 맞춰 행동하게 함', guard: '비난하거나 깎아내리지 않음' },
];
export const psychName = (k: string) => PSYCH.find((p) => p.key === k)?.name || k;
/** 버전마다 다른 심리 축 — 다섯 편이 말만 바꾼 같은 광고가 되지 않게 */
export const AXES = [['self', 'risk'], ['loss', 'scarcity'], ['anchor', 'authority'], ['curiosity', 'ease'], ['future', 'identity']];

const BANNED: [RegExp, string][] = [
  [/(승인|한도|대출|지원|금리|선정|합격)[^.\n]{0,8}(보장|확정|확약)(?!\s*(하지|하진|하는 (것은|건) 아|할 수 없|되지|되는 (것은|건) 아|은 아니|이 아니))|100\s*%|무조건|누구나|반드시 (받|승인)|전원/, '승인 · 한도 보장으로 읽히는 표현'],
  [/긴급\s*속보|속보|단독\s*보도|뉴스|NEWS|기자입니다|앵커/i, '실제 뉴스로 오인할 표현'],
  [/선착순|마감\s*임박|오늘만|곧 마감|마지막 기회/, '근거 없는 재촉'],
  [/(저희(는|가)?|우리(는|가))[^.\n]{0,6}(정부|공공기관|중기부|중진공|공단)|정부\s*(공식|지정|인증)|국가\s*(공인|지정)/, '정부 · 공공기관 사칭으로 읽히는 표현'],
];
/** 숫자는 단위까지 묶어 비교 ("1월 7일"이 있어도 "7억"은 새 숫자) */
const UNIT = '조|억|천만|백만|만|천|%|년|개월|월|일|주|명|곳|건|시간|분|초|배|회|원|세|가구|개';
const numbers = (t: string) => [...t.replace(/퍼센트|프로(?=[\s로의가를은]|$)/g, '%').matchAll(new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})?`, 'g'))].map((m) => m[1].replace(/,/g, '') + (m[2] || ''));
const HANGUL_NUM = /[일이삼사오육칠팔구십]+\s*(억|천만|백만|퍼센트|프로)/;

/** 원본 광고에 있는 모든 글자 (숫자 근거) */
export function specText(s: AdSpec) {
  return [s.notes, s.tag.t, ...s.title.map((t) => t.t), ...s.scenes.flatMap((x) => [x.narration, x.low, x.caps, x.head, x.stamp, x.src, x.body, ...(x.rows || []).flatMap((r) => [r.a, r.b, r.c, r.d])])].filter(Boolean).join('\n');
}
/** 새 문구 검사: 원본에 없는 숫자 · 금지 표현 → 문제 목록 (있으면 자동 렌더하지 않음) */
export function checkVersion(texts: (string | undefined)[], base: AdSpec, extra = ''): string[] {
  const t = texts.filter(Boolean).join('\n'), src = `${specText(base)}\n${extra}`, out: string[] = [];
  const have = new Set(numbers(src));
  const bad = [...new Set(numbers(t.replace(/\d+\s*(가지|단계|번째)/g, '')))].filter((n) => !have.has(n) && !(/\d$/.test(n) && [...have].some((h) => h.replace(/\D+$/, '') === n)));
  if (bad.length) out.push(`원본에 없는 숫자: ${bad.join(', ')}`);
  const h = t.match(HANGUL_NUM); if (h && !src.includes(h[0])) out.push(`원본에 없는 숫자 표현: ${h[0]}`);
  for (const [re, msg] of BANNED) { const m = t.match(re); if (m && !src.includes(m[0])) out.push(`${msg}: "${m[0]}"`); }
  return out;
}
