/** 콘텐츠 유형 목록 (클라이언트 · 서버 공용 — 서버 의존 없음) */
export type ContentKind = 'briefing' | 'tip' | 'info' | 'review' | 'post_only';
export const KINDS: { key: ContentKind; label: string; desc: string }[] = [
  { key: 'briefing', label: '공고 브리핑', desc: '진행 중 공고 · 랜딩(카운트다운) + 정보글 + 영상' },
  { key: 'tip', label: '팁 영상', desc: '알아두면 돈 되는 팁 · 정보글 + 영상 (랜딩 없음)' },
  { key: 'info', label: '정보·체크 영상', desc: '알아둘 기준 · 체크리스트 · 신청 유도 없음 (정보글 + 영상, 랜딩 없음 · 끝은 저장 · 공유)' },
  { key: 'review', label: '고객 후기 영상', desc: '등록된 실제 사례를 고객 1인칭 이야기로 (결과 → 어려움 → 계기 → 해결 → 달라진 삶) · 후기 정보글 + 영상, 랜딩 없음' },
  { key: 'post_only', label: '정보글만', desc: '조사 → 정보글만 홈페이지에 (영상 없음)' },
];
export const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k.key, k.label]));
export const normKind = (v: any): ContentKind => (['briefing', 'tip', 'info', 'review', 'post_only'].includes(v) ? v : 'briefing');

