/**
 * 홈페이지 세부 주소 (v46) — 정보글 /{slug}.html · 오늘의 랜딩 /{lp}.html
 *   기본: 정보글 단계 AI 가 주제로 짧은 영문 주소(slug)를 만듦 → 랜딩 = slug + 접미사(기본 -apply)
 *   직접 지정: 작업 화면 [🌐 홈페이지 게시]에서 고치면 contents.post.site_slug · site_lp_slug 에 저장 (AI 값보다 우선)
 *   설정 tpf_slug_mode: 'number'(기본 · v49: 정보글 info-8 · 랜딩 landing-8 — 숏폼마다 같은 번호를 관리자가 매김)
 *                     | 'ai'(주제 영문 주소) | 'code'(예전: notice-번호 · today.html?c=코드)
 */
import type { Settings } from './types';

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/;
const RESERVED = new Set(['index', 'about', 'business', 'cases', 'ceo', 'complete', 'contact', 'events', 'fund-export', 'fund-facility', 'fund-info', 'fund-operating', 'fund-refinance', 'fund-startup', 'funds-open', 'go', 'notice', 'privacy', 'today', 'vision', 'sitemap', 'robots']);

/** 아무 문자열 → 주소 후보 (안 되면 null) */
export function toSlug(v: unknown, max = 60): string | null {
  const s = String(v ?? '').toLowerCase().trim().replace(/\.html?$/, '').replace(/[\s_/]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, max).replace(/-$/, '');
  if (!SLUG_RE.test(s) || RESERVED.has(s) || /^(notice|info|landing)-\d+$/.test(s)) return null; // 번호 주소는 관리자가 매김
  return s;
}

export function slugsOf(c: any, s: Partial<Settings>) {
  const p = c?.post || {};
  const mode = s.tpf_slug_mode || 'number';
  if (mode === 'code') return { post: toSlug(p.site_slug), lp: toSlug(p.site_lp_slug), auto: false, numbered: false };
  // 번호 방식: 직접 정한 주소가 없으면 관리자가 info-번호 · landing-번호 를 매김 (같은 숏폼 = 같은 번호)
  if (mode === 'number') return { post: toSlug(p.site_slug), lp: toSlug(p.site_lp_slug), auto: !p.site_slug, numbered: true };
  const post = toSlug(p.site_slug) || toSlug(p.slug);
  const suffix = String(s.tpf_lp_suffix ?? '-apply').trim();
  const lp = toSlug(p.site_lp_slug) || (post ? toSlug(`${post.slice(0, 60 - suffix.length)}${suffix}`) : null);
  return { post, lp: lp && lp !== post ? lp : null, auto: !p.site_slug, numbered: false };
}
