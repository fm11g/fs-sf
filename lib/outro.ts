/** 엔딩 카드 설정 → 영상 props (렌더 워커 · 미리보기 공용 규칙) */
export function outroOf(s: any) {
  if (s?.outro_on === false) return null;
  return { on: true, sec: Number(s?.outro_sec) || 2.8, url: s?.outro_url || s?.tpf_site_url || 'https://todaypolicyfund.co.kr', tagline: s?.outro_tagline || '', logoUrl: s?.outro_logo_url || '' };
}
