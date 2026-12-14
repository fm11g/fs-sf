/**
 * 고객 후기 영상 (v63 · content_kind = 'review') — 실제 사례 → 이야기 재료 · 사실 검사
 * 원칙: 숫자 · 사건 · 계기는 등록된 사례 원문에만 근거. 원문 스냅숏(review.source)을 조사에 저장해 이후 단계가 대조.
 */
import { STORY_FIELDS, storyScore, type LandingCase } from './cases';

/** 후기 영상 후보: 확인 완료 우선 → 이야기 칸 많은 순 → 덜 쓴 순 */
export function rankForReview(list: LandingCase[]): LandingCase[] {
  const pool = list.some((x) => x.verified) ? list.filter((x) => x.verified) : list;
  return [...pool].sort((a, b) => (storyScore(b) - storyScore(a)) * 10 + ((a.used_count || 0) - (b.used_count || 0)));
}

/** 조사에 남기는 사례 원문 스냅숏 (화면에 안 나가는 메모 · 사진 제외) */
export function caseSource(k: LandingCase) {
  return {
    id: k.id, industry: k.industry, years: k.years ?? null, amount: k.amount, rate: k.rate || '', duration: k.duration || '',
    fund_type: k.fund_type || '', count: k.count || '', title: k.title, body: k.body, story: k.story || {}, verified: !!k.verified,
  };
}

const sourceText = (src: any) => [src?.amount, src?.rate, src?.duration, src?.count, src?.years ? `${src.years}년` : '', src?.title, src?.body,
  ...Object.values(src?.story || {})].filter(Boolean).join(' ');

/** "2억 원 · 3주 · 2.5% · 7년차" 같은 숫자 토큰 */
function numTokens(text: string): string[] {
  return (String(text || '').match(/\d[\d,.]*\s*(억|천만|천|백만|만|원|%|주|개월|달|일|년|회|배|명)?/g) || [])
    .map((x) => x.replace(/\s+/g, '').replace(/,/g, '')).filter((x) => /\d/.test(x) && x.length > 1 || /\d(억|%|주|개월|년)/.test(x));
}
/** 억/만 단위를 원 단위 숫자로 (대조용) */
function won(tok: string): number | null {
  const m = tok.match(/^([\d.]+)(억|천만|백만|만)?(원)?$/);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === '억' ? n * 1e8 : m[2] === '천만' ? n * 1e7 : m[2] === '백만' ? n * 1e6 : m[2] === '만' ? n * 1e4 : m[3] ? n : null;
}
/** 글 속 숫자 중 사례 원문에 없는 것 */
export function unknownNumbers(text: string, src: any): string[] {
  const hay = sourceText(src).replace(/\s+/g, '').replace(/,/g, '');
  const hayWon = new Set(numTokens(sourceText(src)).map(won).filter((x): x is number => x != null));
  const amt = Number(String(src?.amount || '').replace(/[^\d]/g, ''));
  if (amt) hayWon.add(amt);
  const out = new Set<string>();
  for (const t of numTokens(text)) {
    if (/^(1|2|3)(가지|번)?$/.test(t)) continue;
    if (hay.includes(t)) continue;
    const w = won(t);
    if (w != null && [...hayWon].some((h) => Math.abs(h - w) < 1)) continue;
    const bare = t.replace(/(원|주|개월|달|일|년|회|배|명|%)$/, '');
    if (bare && /^\d+$/.test(bare) && Number(bare) <= 3) continue;
    if (bare && hay.includes(bare) && !/억|만/.test(t)) continue;
    out.add(t);
  }
  return [...out];
}

/** 조사 산출물 정리: 고른 사례가 목록에 있는지 확인하고 원문 스냅숏을 붙임 */
export function finalizeReview(out: any, cases: LandingCase[] | undefined): any {
  const rv = out?.review || {};
  const id = Number(rv.case_id);
  const k = cases?.find((x) => Number(x.id) === id) || (cases?.length && !id ? cases[0] : undefined);
  if (!k) return { ...out, review: { ...rv, case_id: null, source: null } };
  const who = rv.who || `${k.industry}${k.years ? ` ${k.years}년차` : ''} 대표`;
  return { ...out, review: { ...rv, case_id: k.id, who, source: caseSource(k) } };
}

/** 조사 검사 */
export function reviewResearchFindings(out: any): { level: 'error' | 'warn'; msg: string }[] {
  const r: { level: 'error' | 'warn'; msg: string }[] = [];
  const rv = out?.review;
  if (!rv?.case_id || !rv?.source) return [{ level: 'error', msg: '후기 영상인데 고른 실제 사례(review.case_id)가 없음 — 실제 사례 메뉴에 사례를 등록하세요' }];
  if (!rv.source.verified) r.push({ level: 'warn', msg: `사례 #${rv.case_id} 는 「확인 완료」 전 — 고객 동의 · 근거 확인 후 게시하세요` });
  const empty = [!rv.hook?.struggle && '결과 훅', !rv.pain?.text && '겪은 어려움', !(rv.turn?.trigger || (rv.turn?.learned || []).filter(Boolean).length) && '계기 · 상담',
    !(rv.after?.items || []).filter(Boolean).length && '지금 달라진 것'].filter(Boolean);
  if (empty.length) r.push({ level: 'warn', msg: `이야기 빈 칸: ${empty.join(' · ')} — 사례의 「후기 영상용 이야기」를 채우면 자연스러워집니다` });
  const filled = STORY_FIELDS.filter((f) => String(rv.source.story?.[f.k] || '').trim()).length;
  if (filled < 3) r.push({ level: 'warn', msg: `사례 이야기 칸 ${filled}/7 — 본문만으로 만들면 장면이 비슷해질 수 있음` });
  const txt = JSON.stringify({ hook: rv.hook, pain: rv.pain, worst: rv.worst, tried: rv.tried, turn: rv.turn, merit: rv.merit, after: rv.after, close: rv.close });
  const bad = unknownNumbers(txt, rv.source);
  if (bad.length) r.push({ level: 'error', msg: `사례 원문에 없는 숫자: ${bad.slice(0, 6).join(', ')} — 원문 숫자만 쓰세요` });
  if (!rv.hook?.duration && !rv.source.duration) r.push({ level: 'warn', msg: '걸린 기간이 없어 "N주 만에" 훅을 못 씀 — 사례에 「승인까지 걸린 기간」 입력 권장' });
  return r;
}

/** 대사 · 카피 검사: 원문에 없는 숫자 · 과장 · 재구성 표기 */
export function reviewTextFindings(texts: string[], src: any, opts: { needDisclosure?: boolean } = {}): { level: 'error' | 'warn'; msg: string }[] {
  const r: { level: 'error' | 'warn'; msg: string }[] = [];
  if (!src) return [{ level: 'error', msg: '조사에 실제 사례 원문(review.source)이 없음 — 01 조사를 다시 만드세요' }];
  const all = texts.filter(Boolean).join(' ');
  const bad = unknownNumbers(all, src);
  if (bad.length) r.push({ level: 'error', msg: `사례 원문에 없는 숫자: ${bad.slice(0, 6).join(', ')}` });
  const hype = all.match(/무조건|누구나|100%|인생이 바뀌|기적|강력 추천|절대 (안|못)|반드시 (나|받)/g);
  if (hype?.length) r.push({ level: 'warn', msg: `후기 과장 표현: ${[...new Set(hype)].join(', ')} — 담담한 사실로` });
  if (opts.needDisclosure && !/재구성|실제 (상담 )?사례/.test(all)) r.push({ level: 'warn', msg: '"실제 상담 사례 재구성" 표기가 없음 (첫 · 마지막 장면 sub)' });
  return r;
}
