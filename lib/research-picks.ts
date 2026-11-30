/** 조사 후보 고르기 — 화면 · 서버 공용 (순수 함수) */
export type Pick = { topic: string; program?: string; agency?: string; amount?: string; why?: string; deadline_iso?: string; url?: string; status?: string };

/** 후보 상세 → 조사 지시 (그 공고로 조사) */
export function pickBrief(p: Pick) {
  return [
    `조사 후보에서 운영자가 고른 주제입니다. 이 공고로 조사하세요: "${p.topic}"`,
    p.program && `공고: ${p.program}${p.agency ? ` (${p.agency})` : ''}`,
    p.amount && `한도: ${p.amount}`,
    p.deadline_iso && `알려진 마감: ${p.deadline_iso} — 원문으로 다시 확인`,
    p.url && `원문 후보: ${p.url}`,
    p.why && `고른 이유: ${p.why}`,
    '마감이 이미 지났거나 취소된 것으로 확인되면 candidates 에 그 사실을 적고, 가장 가까운 진행 중 · 예정 공고로 바꿔 조사하세요.',
  ].filter(Boolean).join('\n');
}


const norm = (s: unknown) => String(s ?? '').replace(/[\s·\-_,.()'"“”‘’「」\[\]]/g, '').toLowerCase();

/** 후보 중 이번 조사 주제와 같은 것 (selected 표시 → 없으면 글자 비교) */
export function currentIndex(r: any): number {
  const cs: any[] = r?.candidates || [];
  const i = cs.findIndex((c) => c?.selected === true);
  if (i >= 0) return i;
  const t = norm(r?.topic), pg = norm(r?.program?.name);
  let best = -1, score = 0;
  cs.forEach((c, k) => {
    const ct = norm(c?.topic), cp = norm(c?.program);
    let sc = 0;
    if (ct && t && (ct === t || ct.includes(t) || t.includes(ct))) sc += 2;
    if (cp && pg && (cp === pg || cp.includes(pg) || pg.includes(cp))) sc += 2;
    if (sc > score) { score = sc; best = k; }
  });
  return best;
}
