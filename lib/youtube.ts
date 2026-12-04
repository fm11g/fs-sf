import { google } from 'googleapis';

/** Vercel 미리보기(배포마다 바뀌는) 주소인지 — 예: fs-gnlq76tgy-fm11g.vercel.app */
export const isPreviewHost = (u: string) => /^https?:\/\/[^/]+-[a-z0-9]{9}-[^/.]+\.vercel\.app/i.test(u);

/**
 * 유튜브 OAuth 에 쓸 '고정' 주소 = 이 공장(관리자) 자신의 주소. 구글에 등록한 리디렉션 URI 와 매번 같아야 함.
 * ※ 설정의 '사이트 URL'은 홈페이지(todaypolicyfund.co.kr 등 — 공장이 아님)일 수 있어서 쓰지 않음 (v45.1)
 * 우선순위: YT_OAUTH_ORIGIN(직접 지정) > Vercel Production 주소 > 지금 접속한 주소(미리보기 주소가 아니면) > 그 외
 */
export function oauthOrigin(reqOrigin: string, _siteSetting?: string) {
  const clean = (v?: string) => String(v || '').trim().replace(/\/+$/, '');
  const ok = (v: string) => /^https:\/\//.test(v) && !isPreviewHost(v);
  const cands = [
    clean(process.env.YT_OAUTH_ORIGIN),
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${clean(process.env.VERCEL_PROJECT_PRODUCTION_URL)}` : '',
    clean(reqOrigin),
  ].filter(ok);
  return cands[0] || clean(reqOrigin);
}
export const ytRedirectUri = (origin: string) => `${origin}/api/oauth/youtube/callback`;

export function oauthClient(origin: string) {
  return new google.auth.OAuth2(process.env.YT_CLIENT_ID, process.env.YT_CLIENT_SECRET, ytRedirectUri(origin));
}
