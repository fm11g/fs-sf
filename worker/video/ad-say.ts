/**
 * 읽기 대본 — 화면 대사를 성우가 읽는 글로 (숫자는 한글 발음, 쉬는 곳 표시). 사이트 · 렌더 워커 공용, 순수 함수
 */
const D = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const N1 = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], N10 = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
/** 정수 → 한자어 읽기 (2506 → 이천오백육) */
export function sino(n: number): string {
  if (!n) return '영';
  let out = '', g = 0;
  for (; n > 0; n = Math.floor(n / 1e4), g++) {
    let q = n % 1e4, s = '';
    for (let k = 0; q > 0; q = Math.floor(q / 10), k++) if (q % 10) s = (q % 10 === 1 && k ? '' : D[q % 10]) + ['', '십', '백', '천'][k] + s;
    if (s) out = (s === '일' && g === 1 && n < 1e4 ? '' : s) + ['', '만', '억', '조'][g] + out;
  }
  return out;
}
const native = (n: number) => (n > 0 && n < 100 ? (n === 20 ? '스무' : N10[Math.floor(n / 10)] + N1[n % 10]) : sino(n));
const COUNT = '가지|개(?!월)|명|곳|살|시간|시(?!설|장|작|대|중)|번째|번|달|배';
const TOKEN = new RegExp(`(\\d{2,4}(?:-\\d{3,4})+)|(\\d[\\d,]*)(?:\\.(\\d+))?(\\s*)(%p|%\\s*포인트|퍼센트포인트|%|${COUNT}|월)?`, 'g');
type Part = { raw: string; read: string; loose?: boolean };
/** 대사를 글자 · 숫자 조각으로 나누고 숫자마다 읽는 법을 붙임 */
function parts(t: string): Part[] {
  const out: Part[] = []; let at = 0;
  for (const m of t.matchAll(TOKEN)) {
    if (m.index! > at) out.push({ raw: t.slice(at, m.index), read: t.slice(at, m.index) });
    at = m.index! + m[0].length;
    if (m[1]) { out.push({ raw: m[0], read: m[1].replace(/\d/g, (d) => (d === '0' ? '공' : D[Number(d)])).replace(/-/g, ' '), loose: true }); continue; }
    const n = Number(m[2].replace(/,/g, '')), u = (m[5] || '').replace(/\s/g, ''), gap = m[4] || '';
    const dec = m[3] ? ` 점 ${[...m[3]].map((d) => D[Number(d)]).join(' ')}` : '';
    if (/^%p$|포인트$/.test(u)) out.push({ raw: m[0], read: `${sino(n)}${dec} 퍼센트포인트` });
    else if (u === '%') out.push({ raw: m[0], read: `${sino(n)}${dec} 퍼센트` });
    else if (u === '월') out.push({ raw: m[0], read: n === 6 ? '유월' : n === 10 ? '시월' : `${sino(n)}월` });
    else if (u) out.push({ raw: m[0], read: `${m[3] ? sino(n) + dec : native(n)} ${u}`, loose: true });
    else out.push({ raw: m[0], read: n === 1 && !dec && /^만/.test(t.slice(at)) ? '' : `${sino(n)}${dec}${gap}` }); // 1만 → 만
  }
  if (at < t.length) out.push({ raw: t.slice(at), read: t.slice(at) });
  return out;
}
/** 규칙만으로 만든 읽기 대본 (Claude 를 못 쓸 때) */
export const sayRule = (t: string) => parts(t.replace(/(\d[\d,.]*\s*(?:조|억|만|천|원|월|일|년|%)?)\s*[~–]\s*(?=\d)/g, '$1에서 ')).map((p) => p.read).join('').replace(/\s+/g, ' ').trim();

const TAGS = /\[(pause|emphasis)\]/g;
const bare = (t: string) => t.replace(TAGS, '').replace(/[^\p{L}\p{N}]/gu, '');
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 읽기 대본이 대사와 같은 말인지 확인. 문제가 있으면 이유, 없으면 '' */
export function sayProblem(narration: string, say: string): string {
  const s = say.trim();
  if (!s) return '비어 있음';
  if (/[[\]<>]/.test(s.replace(TAGS, ''))) return '쓸 수 없는 표시가 있음';
  if ((s.match(TAGS) || []).length > 3) return '쉬는 표시가 너무 많음';
  if (/\d/.test(s)) return '숫자가 한글 발음으로 바뀌지 않음';
  const src = narration.replace(/(\d[\d,.]*\s*(?:조|억|만|천|원|월|일|년|%)?)\s*[~–]\s*(?=\d)/g, '$1에서 ');
  const re = parts(src).map((p) => {
    if (p.loose) return `(?:${esc(bare(p.read))}|[가-힣]{1,14})`;
    // 영어 약자는 한글 발음으로 바꿔도 됨
    return bare(p.read).split(/([A-Za-z]+)/).map((x) => (/^[A-Za-z]+$/.test(x) ? `(?:${x}|[가-힣]{1,24})` : esc(x))).join('');
  }).join('');
  return new RegExp(`^${re}$`, 'u').test(bare(s)) ? '' : '대사와 다르게 바뀐 말이나 숫자가 있음';
}
