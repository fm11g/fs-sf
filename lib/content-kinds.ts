/** 콘텐츠 유형 목록 (클라이언트 · 서버 공용 — 서버 의존 없음) */
export type ContentKind = 'briefing' | 'tip' | 'post_only';
export const KINDS: { key: ContentKind; label: string; desc: string }[] = [
  { key: 'briefing', label: '공고 브리핑', desc: '진행 중 공고 · 랜딩(카운트다운) + 정보글 + 영상' },
  { key: 'tip', label: '팁 영상', desc: '알아두면 돈 되는 팁 · 정보글 + 영상 (랜딩 없음)' },
  { key: 'post_only', label: '정보글만', desc: '조사 → 정보글만 홈페이지에 (영상 없음)' },
];
export const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.key, k.label]));
export const normKind = (v: any): ContentKind => (['briefing', 'tip', 'post_only'].includes(v) ? v : 'briefing');

