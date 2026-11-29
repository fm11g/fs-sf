/** 관리자 상단 '정보글 사이트 ↗' · '오늘의 랜딩 ↗' 이 가는 주소 (설정 › 홈페이지 연동에서 수정) — 순수 함수 */
import type { Settings } from './types';

export const SITE_LINK_KEYS = ['info', 'landings'] as const;
export type SiteLinkKey = (typeof SITE_LINK_KEYS)[number];
export const SITE_LINK_LABEL: Record<SiteLinkKey, string> = { info: '정보글 사이트', landings: '오늘의 랜딩' };

/** 기본값: 홈페이지 주소가 있으면 홈페이지 첫 화면 · 이벤트(랜딩) 목록, 없으면 공장 안 페이지 */
export function defaultSiteLink(s: Partial<Settings>, key: SiteLinkKey) {
  const site = String(s.tpf_site_url || '').trim().replace(/\/+$/, '');
  if (key === 'info') return site ? `${site}/` : '/policy';
  return site ? `${site}/events.html` : '/l/today';
}

export function siteLink(s: Partial<Settings>, key: SiteLinkKey) {
  const v = String(s.site_links?.[key] || '').trim();
  return /^https?:\/\/[^\s"'<>]+$/.test(v) || /^\/[A-Za-z0-9/_\-?=&.]*$/.test(v) ? v : defaultSiteLink(s, key);
}
