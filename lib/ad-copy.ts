/** 유튜브 · 인스타 광고 문구 — 글자 수 규칙 (순수 모듈, 화면 · 서버 공용) */
export type AdCopy = { headline1: string; headline2: string; long: string; desc: string; message: string; link: string; cta: string; business: string; logo_url: string };
export const EMPTY_COPY: AdCopy = { headline1: '', headline2: '', long: '', desc: '', message: '', link: '', cta: 'LEARN_MORE', business: '', logo_url: '' };
/** Google Ads 는 한글을 2칸으로 셈 */
export const width = (t: string) => [...t].reduce((n, c) => n + (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7a3\uff00-\uff60]/.test(c) ? 2 : 1), 0);
export const LIMITS: [keyof AdCopy, string, number, string][] = [
  ['headline1', '짧은 제목', 30, '유튜브 · 인스타'], ['headline2', '제목 2', 40, '유튜브'], ['long', '긴 제목', 90, '유튜브'], ['desc', '설명', 90, '유튜브'], ['business', '업체 이름', 25, '유튜브'],
];
export const CTAS: [string, string][] = [['LEARN_MORE', '더 알아보기'], ['APPLY_NOW', '지금 신청하기'], ['CONTACT_US', '문의하기'], ['SIGN_UP', '가입하기'], ['GET_QUOTE', '견적 받기']];
export function copyProblems(c: AdCopy, platform: 'youtube' | 'instagram', full: boolean): string[] {
  const out: string[] = [];
  if (!full) return out;
  if (!/^https:\/\/[^\s]+\.[^\s]+/.test(c.link)) out.push('연결할 페이지 주소(https://…)를 넣어 주세요');
  if (platform === 'youtube') {
    for (const [k, l, m] of LIMITS) { const w = width(c[k] || ''); if (!w && k !== 'headline2') out.push(`${l}이 비어 있습니다`); if (w > m) out.push(`${l}이 깁니다 (한글 ${Math.floor(m / 2)}자까지)`); }
    if (!c.logo_url) out.push('정사각형 로고가 필요합니다');
  } else { if (!c.message.trim()) out.push('인스타 본문이 비어 있습니다'); if (!c.headline1.trim()) out.push('짧은 제목이 비어 있습니다'); }
  return out;
}
export function cleanCopy(x: any): AdCopy {
  const s = (v: any, n: number) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, n);
  return { headline1: s(x?.headline1, 60), headline2: s(x?.headline2, 60), long: s(x?.long, 120), desc: s(x?.desc, 120), message: s(x?.message, 1000), business: s(x?.business, 40), link: s(x?.link, 500).trim(), cta: CTAS.some((c) => c[0] === x?.cta) ? x.cta : 'LEARN_MORE', logo_url: /^https?:\/\//.test(x?.logo_url || '') ? s(x.logo_url, 600) : '' };
}
/** 어느 광고에서 온 신청인지 구분되는 주소 */
export function trackLink(link: string, platform: string, adId: string) {
  try { const u = new URL(link); for (const [k, v] of [['utm_source', platform], ['utm_medium', 'paid'], ['utm_campaign', `ad-${adId.slice(0, 8)}`]]) if (!u.searchParams.has(k)) u.searchParams.set(k, v); return u.toString(); } catch { return link; }
}
