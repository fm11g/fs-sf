/**
 * 숏폼 고유 코드 · 추적 링크 (순수 함수)
 * 코드: slug 2026-11-19-a1b2 → 261119a1b2 (홈페이지 leads.track_code · shorts.code 와 같은 값)
 * 링크: {홈페이지}/go.html?c=코드&ch=…  → 홈페이지 go.html 이 그 숏폼 정보글(없으면 신청폼)로 보내고 유입을 기록
 *   ch: yt 유튜브 설명 · ytc 유튜브 고정 댓글 · ig 인스타 캡션 · igc 인스타 첫 댓글 · igp 인스타 프로필(c=today)
 */
export const CODE_RE = /^[a-z0-9]{4,24}$/;
export type TrackCh = 'yt' | 'ytc' | 'ig' | 'igc' | 'igp';
const MEDIUM: Record<TrackCh, [string, string]> = {
  yt: ['youtube', 'shorts_description'], ytc: ['youtube', 'shorts_comment'],
  ig: ['instagram', 'reels_caption'], igc: ['instagram', 'reels_comment'], igp: ['instagram', 'profile'],
};

export function trackCode(slug: string) {
  const m = /^\d{2}(\d{2})-(\d{2})-(\d{2})-([a-z0-9]+)$/i.exec(String(slug || ''));
  const code = m ? `${m[1]}${m[2]}${m[3]}${m[4]}`.toLowerCase() : String(slug || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(-16);
  return CODE_RE.test(code) ? code : null;
}

/** to: 'lp' 오늘의 랜딩(마감 뒤엔 정보글) · 'post' 정보글 고정 · 없으면 자동 */
export function trackedLink(site: string, code: string, ch: TrackCh, to?: 'lp' | 'post') {
  const base = String(site || '').replace(/\/+$/, '');
  const [src, med] = MEDIUM[ch];
  return `${base}/go.html?c=${encodeURIComponent(code)}&ch=${ch}${to ? `&to=${to}` : ''}&utm_source=${src}&utm_medium=${med}&utm_campaign=${encodeURIComponent(code)}${to ? `&utm_content=${to}` : ''}`;
}

/**
 * 짧은 추적 링크 (v48) — {홈페이지}/{글자}/{코드}[/n]
 *   글자: y 유튜브 설명 · c 유튜브 고정 댓글 · g 인스타 캡션 · i 인스타 첫 댓글 · p 인스타 프로필
 *   /n 이 붙으면 정보글 고정(to=post), 없으면 랜딩(마감 뒤엔 정보글)
 *   홈페이지 404.html 이 이 모양을 go.html?c=…&ch=…&to=… 로 바꿔 보냄 (파일을 따로 만들지 않음)
 *   bare=true → https:// 없이 (인스타 댓글처럼 눌리지 않는 곳에서 읽기 쉽게)
 */
export const SHORT_LETTER: Record<TrackCh, string> = { yt: 'y', ytc: 'c', ig: 'g', igc: 'i', igp: 'p' };
export function shortLink(site: string, code: string, ch: TrackCh, to?: 'lp' | 'post', bare = false) {
  const base = String(site || '').replace(/\/+$/, '');
  const url = `${base}/${SHORT_LETTER[ch]}/${encodeURIComponent(code)}${to === 'post' ? '/n' : ''}`;
  return bare ? url.replace(/^https?:\/\//, '').replace(/^www\./, '') : url;
}

/** 인스타 프로필 고정 링크 — 항상 가장 최근 숏폼 정보글로 */
export const profileLink = (site: string) => `${String(site || '').replace(/\/+$/, '')}/go.html?c=today&ch=igp&utm_source=instagram&utm_medium=profile`;

/** 플랫폼 영상별 신청 수: 자기 채널 신청 + (검색·정보글·기타) 신청을 조회수 비율로 나눠 가짐 */
export function postLeads(stats: { by_channel?: Record<string, number> } | null | undefined, platform: string, views: number, siblingViews: number) {
  if (!stats) return null;
  const bc = stats.by_channel || {};
  const own = Number(bc[platform] || 0);
  const organic = Object.entries(bc).filter(([k]) => k !== 'youtube' && k !== 'instagram').reduce((a, [, v]) => a + Number(v || 0), 0);
  const total = Math.max(0, views) + Math.max(0, siblingViews);
  const share = organic ? organic * (total > 0 ? Math.max(0, views) / total : siblingViews > 0 ? 0.5 : 1) : 0;
  return { leads: Math.round((own + share) * 100) / 100, own, organic_share: Math.round(share * 100) / 100, by_channel: bc };
}
