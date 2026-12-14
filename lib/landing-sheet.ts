/**
 * 랜딩 설계 시트 (v61) — 23개 항목을 먼저 채우고, 그 시트가 곧 홈페이지 랜딩의 9개 블록이 됨.
 *  1 상품명 · 2 이상적인 고객 · 3 지금 상정하는 고객 · 4 오퍼 · 5 포지셔닝 · 6 상품 내용 · 7 베네핏 · 8 고객의 망설임 · 9 정리
 * 화면에 나가지 않는 항목(신규/기존 · 연령대 · 성별 · 프런트/백엔드)은 말투 · 단어 선택에만 씀.
 */

const S = (v: unknown, n: number) => String(v ?? '').replace(/\\n/g, '\n').trim().slice(0, n);
const L = (v: unknown, k: number, n: number) => (Array.isArray(v) ? v : []).map((x) => S(x, n)).filter(Boolean).slice(0, k);

export type LandingSheet = {
  product: string;                                   // ① 상품명
  ideal: string;                                     // ② 이상적인 고객
  persona: { stage: string; age: string; gender: string; pains: string[]; status_quo: string }; // ③~⑦
  offer: { price: string; bonus: string[]; guarantee: string; limit: string; deadline: string; cta: string }; // ⑧~⑬
  positioning: { voice: string[]; usp: string[] };   // ⑭ ⑮
  content: { tier: string; oneliner: string; details: string[]; how_to: string[]; provider: string; evidence: string[] }; // ⑯~⑳
  benefits: string[];                                // ㉑ 핵심 혜택 3
  objections: { q: string; a: string }[];            // ㉒
  summary: string;                                   // ㉓ 누가 · 무엇을 해서 · 어떻게 되었나
};

export function cleanSheet(v: any): LandingSheet | null {
  if (!v || typeof v !== 'object') return null;
  const p = v.persona || {}, o = v.offer || {}, ps = v.positioning || {}, ct = v.content || {};
  const sh: LandingSheet = {
    product: S(v.product, 60),
    ideal: S(v.ideal, 120),
    persona: { stage: S(p.stage, 20), age: S(p.age, 20), gender: S(p.gender, 20), pains: L(p.pains, 3, 80), status_quo: S(p.status_quo, 140) },
    offer: { price: S(o.price, 30), bonus: L(o.bonus, 3, 60), guarantee: S(o.guarantee, 100), limit: S(o.limit, 80), deadline: S(o.deadline, 60), cta: S(o.cta, 20) },
    positioning: { voice: L(ps.voice, 3, 60), usp: L(ps.usp, 3, 90) },
    content: { tier: S(ct.tier, 10), oneliner: S(ct.oneliner, 80), details: L(ct.details, 5, 90), how_to: L(ct.how_to, 4, 80), provider: S(ct.provider, 160), evidence: L(ct.evidence, 4, 100) },
    benefits: L(v.benefits, 3, 90),
    objections: (Array.isArray(v.objections) ? v.objections : []).filter((x: any) => x?.q && x?.a).slice(0, 5).map((x: any) => ({ q: S(x.q, 80), a: S(x.a, 260) })),
    summary: S(v.summary, 140),
  };
  return sh.product || sh.summary || sh.benefits.length ? sh : null;
}

/** 규칙 검사: 비어 있는 블록 */
export function sheetFindings(sh: LandingSheet | null, hasDeadline: boolean): { level: 'warn' | 'error'; msg: string }[] {
  if (!sh) return [{ level: 'warn', msg: '랜딩 설계 시트(site.sheet)가 없음 — 홈페이지 랜딩이 예전 구성으로 나갑니다' }];
  const out: { level: 'warn' | 'error'; msg: string }[] = [];
  const miss: string[] = [];
  if (!sh.product) miss.push('① 상품명');
  if (!sh.ideal) miss.push('② 이상적인 고객');
  if (sh.persona.pains.length < 2) miss.push('⑥ 고객의 문제 · 고통(2~3개)');
  if (!sh.persona.status_quo) miss.push('⑦ 현상 유지 편향');
  if (!sh.offer.price || !sh.offer.guarantee || !sh.offer.cta) miss.push('④ 오퍼(가격 · 보증 · CTA)');
  if (!sh.positioning.usp.length) miss.push('⑮ USP');
  if (!sh.content.oneliner) miss.push('⑰ 한마디로');
  if (!sh.content.details.length) miss.push('⑱ 구체적 내용');
  if (!sh.content.evidence.length) miss.push('⑳ 증거');
  if (sh.benefits.length < 3) miss.push('㉑ 핵심 혜택 3가지');
  if (sh.objections.length < 2) miss.push('㉒ 망설임(2개 이상)');
  if (!sh.summary) miss.push('㉓ 한 줄 정리');
  if (miss.length) out.push({ level: miss.length > 3 ? 'error' : 'warn', msg: `랜딩 시트 빈 항목: ${miss.join(' · ')}` });
  if (!hasDeadline && sh.offer.deadline) out.push({ level: 'warn', msg: `조사에 마감이 없는데 오퍼 마감 기한 "${sh.offer.deadline}" — 근거 확인` });
  if (sh.offer.cta && !/확인|진단|받기|조회|계산|알아보기/.test(sh.offer.cta)) out.push({ level: 'warn', msg: `CTA "${sh.offer.cta}" — 얻는 것이 보이게 (예: "내 한도 무료 확인")` });
  return out;
}

/** 랜딩 단계 프롬프트에 넣는 시트 작성 지침 */
export const SHEET_GUIDE = `## 랜딩 설계 시트 (site.sheet) — 23항목을 먼저 채우고, 이 시트가 홈페이지 랜딩의 9개 블록이 됩니다
시트 순서 = 화면 순서. 각 블록이 앞 블록을 받아 대표님 마음을 한 걸음씩 움직이게 씁니다.
1 상품명 (product) ① — 화면 맨 위 배지. 기관 + 자금 이름 + "무료 자금 진단" 처럼 무엇을 신청하는지 한눈에 (30자 이내)
2 이상적인 고객 (ideal) ② — 이 공고가 가장 잘 맞는 대표님 한 사람. 업종 · 매출 · 업력 · 상황을 좁혀서 (예: "연매출 10억, 업력 5년 차 식품 제조 대표님 — 설비 교체를 미루고 있는")
3 지금 상정하는 고객 (persona) ③~⑦
   - stage ③ 신규/기존 · age ④ 연령대 · gender ⑤ 성별: 화면에 안 나감. 말투와 예시를 고르는 데만 (모르면 "정보 없음")
   - pains ⑥ 대표님이 실제로 겪는 문제 · 갈망 · 고통 3개 — 대표님 말투로 구체적 장면 (예: "은행은 담보부터 묻는다", "원자재 값은 올랐는데 결제는 3개월 뒤")
   - status_quo ⑦ "지금처럼 두면" 생기는 일 — 미루는 마음을 깨는 한 문장. 사실 · 상식 범위 안에서, 겁주기 금지
4 오퍼 (offer) ⑧~⑬ — 우리가 실제로 제공하는 것만(제공 가능한 것 목록)
   - price ⑧ "무료" 처럼 대표님이 내는 비용 · bonus ⑨ 함께 받는 것(예: 준비 서류 체크리스트 · 가능한 자금 목록 — 목록에 있는 것만)
   - guarantee ⑩ 보증 대신 리스크 제거(비용 없음 · 결과 듣고 결정 · 원치 않으면 연락 끝) — 승인 보장 금지
   - limit ⑪ 한정 조건(대상 매출 기준 등 사실) · deadline ⑫ 마감(조사에 있을 때만, 날짜 · 시각) · cta ⑬ 버튼(동사 + 얻는 것, 14자 이내)
5 포지셔닝 (positioning) ⑭ ⑮
   - voice ⑭ 고객의 목소리: 대표님들이 속으로 하는 말 2~3개 (1인칭 짧게, "이미 대출이 있는데 또 될까?") — 후기 · 실명 · 성과처럼 꾸미지 않음
   - usp ⑮ 다른 방법(은행 대출 · 혼자 신청)과 다른 점 2~3개 — 조사 근거 + 우리가 실제로 하는 일
6 상품 내용 (content) ⑯~⑳
   - tier ⑯ front(무료 진단 = 첫 관계) / back — 이 랜딩은 대개 front
   - oneliner ⑰ 이 자금을 한마디로 (질문 1 = 상품명과 연결)
   - details ⑱ 구체적 내용(한도 · 금리 · 기간 · 대상 · 용도) 3~5개, how_to 신청 · 진행 방법 2~4단계
   - provider ⑲ 제공자 전문성 · 신뢰 (운용 기관 + '오늘의 정책자금'이 하는 일 — 지어낸 경력 · 수치 금지)
   - evidence ⑳ 기능 · 효과를 뒷받침하는 증거(공고명 · 기관 발표 · 숫자 출처) 2~4개 — 질문 5(망설임)와 연결
7 베네핏 (benefits) ㉑ — 대표님이 얻는 핵심 혜택 정확히 3개. 기능이 아니라 변화로 ("최대 10억" → "설비 교체 비용을 5년에 나눠 갚습니다")
8 고객의 망설임 (objections) ㉒ — 선입견 · 망설임 · 의심 2~4개와 사실 답변 (비용 · 신용 · 기존 대출 · 연락 부담 · "될 리 없다")
9 정리 (summary) ㉓ — "누가 · 무엇을 해서 · 어떻게 되었나"를 한 줄로. 신청폼 바로 위에 나갑니다
숫자 · 기관 · 날짜는 조사에 있는 것만. 사례는 등록된 실제 사례로만(문구 지어내기 금지).`;

export const SHEET_SCHEMA = `"sheet": { "product": "", "ideal": "", "persona": { "stage": "", "age": "", "gender": "", "pains": ["", "", ""], "status_quo": "" }, "offer": { "price": "", "bonus": [""], "guarantee": "", "limit": "", "deadline": "", "cta": "" }, "positioning": { "voice": ["", ""], "usp": ["", ""] }, "content": { "tier": "front", "oneliner": "", "details": [""], "how_to": [""], "provider": "", "evidence": [""] }, "benefits": ["", "", ""], "objections": [{ "q": "", "a": "" }], "summary": "" }`;
