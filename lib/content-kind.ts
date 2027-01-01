/**
 * 콘텐츠 유형 (v51)
 *   briefing  공고 브리핑 — 랜딩 + 정보글 + 영상 (기본 9장면)
 *   tip       팁 영상     — 정보글 + 영상, 랜딩 없음 (팁 9장면 · 링크는 정보글 하나)
 *   post_only 정보글만    — 조사 → 정보글 → 홈페이지 게시 (영상 · 채널 카피 · 업로드 없음)
 * 생략 단계는 '승인 · 생략' 으로 표시해 다음 단계 의존성을 막지 않음. 유형을 다시 바꾸면 생략했던 단계는 대기로 되돌림.
 */
import { sbAdmin } from './supabase/server';
import type { StepKey } from './steps';

import { KIND_LABEL, normKind, type ContentKind } from './content-kinds';
export { KINDS, KIND_LABEL, normKind, type ContentKind } from './content-kinds';

export const SKIP_STEPS: Record<ContentKind, StepKey[]> = {
  briefing: [],
  tip: ['landing'],
  info: ['landing'],
  review: ['landing'],
  issue: ['landing'],
  post_only: ['plan', 'script', 'landing', 'design', 'copy', 'render', 'publish'],
};
const SKIP_NOTE = (k: ContentKind) => `유형상 생략 (${KIND_LABEL[k]})`;

/** 유형 적용: 생략 단계 표시 · 되돌리기 */
export async function applyKind(contentId: string, kindIn: any) {
  const kind = normKind(kindIn);
  const db = sbAdmin();
  const { error } = await db.from('contents').update({ content_kind: kind }).eq('id', contentId);
  if (error) throw new Error(/content_kind|column/i.test(error.message)
    ? '공장 DB 에 콘텐츠 유형 칸이 없습니다 — Supabase SQL Editor 에서 setup/supabase-all-in-one.sql 을 다시 Run 하세요 (021)'
    : `유형 저장 실패: ${error.message}`);
  const { data: rows } = await db.from('steps').select('step, state, decided_by').eq('content_id', contentId);
  const skip = new Set(SKIP_STEPS[kind]);
  const now = new Date().toISOString();
  for (const r of rows || []) {
    if (skip.has(r.step) && r.state !== 'approved') {
      await db.from('steps').update({ state: 'approved', decided_by: 'skip', decided_at: now, decision_note: SKIP_NOTE(kind), checks: [{ level: 'ok', msg: SKIP_NOTE(kind) }] }).eq('content_id', contentId).eq('step', r.step);
    } else if (!skip.has(r.step) && r.decided_by === 'skip') {
      await db.from('steps').update({ state: 'pending', decided_by: null, decided_at: null, decision_note: null, checks: [] }).eq('content_id', contentId).eq('step', r.step);
    }
  }
  return kind;
}

export const isSkipped = (row: any) => row?.decided_by === 'skip';
