/**
 * 화면 구성(look) · 바탕(tone) 목록과 배정 (v65) — 기획 · 디자인 · 편집기 · 렌더가 같은 목록을 씀.
 * layout = 내용의 종류(숫자 · 비교 · 목록 …), look = 그 내용을 어떻게 앉힐지, tone = 그 장면의 바탕색 분위기.
 * look 이 없거나 'basic' 이면 예전 모양 그대로.
 */
export type LookDef = { key: string; label: string; when: string; tones: Tone[]; ok?: (s: any) => boolean; auto?: (s: any) => boolean /* AI 가 고르지 않았을 때 자동으로 써도 되는 조건 — 뜻이 담긴 모양(지우기 · 계단)은 아무 데나 쓰지 않음 */ };
export type Tone = 'night' | 'paper' | 'brand' | 'ink';
export const TONES: [Tone, string][] = [['night', '기본 (짙은 남색)'], ['paper', '종이 (밝은 미색)'], ['brand', '브랜드 파랑'], ['ink', '먹 (거의 검정)']];

const lines = (s: any) => String(s?.headline || '').split('\n').map((x) => x.trim()).filter(Boolean);
const items = (s: any): string[] => (Array.isArray(s?.items) ? s.items : []).filter(Boolean).map(String);
/** 제목 · 강조어에서 크게 보여 줄 숫자 ("60억" · "3주" · "연 2.5%") */
export function bigNumber(s: any): string {
  const re = /\d[\d,.]*\s?(?:조|억|천만|만|%|가지|개월|주|일|년|배|원|명|번|개)?(?:\s?원)?/;
  for (const e of [...(s?.emphasis || []), s?.headline || '']) { const m = String(e).match(re); if (m && m[0].trim().length <= 7) return m[0].trim(); }
  return '';
}
export const splitLabel = (x: string) => { const m = String(x).match(/^([^:：|]{1,8})[:：|]\s*(.+)$/); return m ? { a: m[1].trim(), b: m[2].trim() } : { a: '', b: String(x).trim() }; };

export const LOOKS: Record<string, LookDef[]> = {
  breaking: [
    { key: 'basic', label: '기본 · 태그와 큰 제목', when: '공고 이름이 중요할 때', tones: ['night'] },
    { key: 'numeral', label: '숫자 먼저', when: '숫자 하나가 가장 센 훅일 때', tones: ['ink', 'brand', 'night'], ok: (s) => !!bigNumber(s) },
    { key: 'full', label: '화면 가득 제목', when: '한 문장이 강할 때 · 반전 · 질문', tones: ['ink', 'paper', 'night'], ok: (s) => lines(s).length >= 2 && lines(s).every((l) => l.length <= 14) },
    { key: 'band', label: '띠로 뒤집기', when: '첫 줄 상황 → 둘째 줄 결과', tones: ['night', 'paper'], ok: (s) => lines(s).length === 2 },
  ],
  headline: [
    { key: 'basic', label: '기본 · 기사 카드', when: '공식 발표 · 보도자료', tones: ['night'] },
    { key: 'editorial', label: '잡지 지면', when: '배경 설명 · 이야기를 시작할 때', tones: ['paper', 'paper', 'night'] },
    { key: 'strike', label: '지우고 다시 쓰기', when: '잘못 아는 것을 바로잡을 때 (첫 줄 = 틀린 생각)', tones: ['ink', 'paper'], ok: (s) => lines(s).length === 2, auto: () => false },
  ],
  document: [
    { key: 'basic', label: '기본 · 공고문 종이', when: '공고문 원문 요약', tones: ['night'] },
    { key: 'check', label: '체크 목록', when: '할 일 · 확인할 것', tones: ['paper', 'night', 'brand'], ok: (s) => items(s).length >= 2 },
    { key: 'tiles', label: '조건 타일', when: '"라벨: 값" 꼴의 조건이 여러 개일 때', tones: ['night', 'ink', 'paper'], ok: (s) => items(s).length >= 2 && items(s).every((x) => splitLabel(x).a) },
  ],
  stat: [
    { key: 'basic', label: '기본 · 큰 숫자', when: '금액 · 한도', tones: ['night'] },
    { key: 'poster', label: '숫자 포스터', when: '숫자가 이 영상의 주인공일 때', tones: ['brand', 'ink', 'paper'], ok: (s) => String(s?.value || '').length <= 6 },
    { key: 'ticket', label: '증서 카드', when: '금리 · 승인 금액처럼 조건이 붙는 숫자', tones: ['night', 'brand'] },
  ],
  list: [
    { key: 'basic', label: '기본 · 번호 줄', when: '요점 정리', tones: ['night'] },
    { key: 'cards', label: '엇갈린 카드', when: '서로 독립된 항목', tones: ['brand', 'night', 'paper'], ok: (s) => items(s).length >= 2 && items(s).length <= 4 },
    { key: 'ladder', label: '계단', when: '순서 · 단계가 있을 때', tones: ['paper', 'ink'], ok: (s) => items(s).length >= 2 && items(s).length <= 4, auto: (s) => /순서|단계/.test(String(s?.headline || '') + String(s?.kicker || '')) },
  ],
  compare: [
    { key: 'basic', label: '기본 · 위아래', when: '두 제도 비교', tones: ['night'] },
    { key: 'side', label: '나란히', when: '둘의 무게가 비슷할 때', tones: ['ink', 'night', 'paper'], ok: (s) => items(s).length === 2 && items(s).every((x) => splitLabel(x).b.length <= 22) },
    { key: 'flip', label: '버리고 고르기', when: '오해 → 사실 · 실수 → 이렇게', tones: ['paper', 'ink'], ok: (s) => items(s).length === 2, auto: (s) => /오해|실수|흔한|틀린|잘못/.test(splitLabel(items(s)[0] || '').a) },
  ],
  quote: [
    { key: 'basic', label: '기본 · 큰 따옴표', when: '기관 인용', tones: ['night'] },
    { key: 'letter', label: '편지지', when: '고객의 말 · 후기', tones: ['night', 'brand'] },
    { key: 'margin', label: '여백과 세로줄', when: '감정이 담긴 한마디', tones: ['ink', 'paper'] },
  ],
  timeline: [
    { key: 'basic', label: '기본 · 세로 일정', when: '날짜가 3개 이상', tones: ['night'] },
    { key: 'calendar', label: '달력 한 장', when: '마감일 하나가 중요할 때', tones: ['night', 'paper'], ok: (s) => { const l = items(s); return l.length >= 2 && /^\d{1,2}[./]\d{1,2}$/.test(splitLabel(l[l.length - 1]).a); } },
    { key: 'steps', label: '이어지는 단계', when: '준비 순서', tones: ['paper', 'brand', 'ink'], ok: (s) => items(s).length >= 2 && items(s).length <= 4 },
  ],
  cta: [
    { key: 'basic', label: '기본 · 안내 띠', when: '신청 방법', tones: ['night'] },
    { key: 'pin', label: '고정 댓글 카드', when: '댓글로 보낼 때', tones: ['brand', 'paper', 'night'] },
    { key: 'full', label: '화면 가득 마무리', when: '마지막 한마디가 중요할 때', tones: ['ink', 'brand'], ok: (s) => lines(s).every((l) => l.length <= 14) },
  ],
};
export const looksFor = (layout?: string) => LOOKS[layout === 'hook' ? 'breaking' : String(layout)] || [];
export const lookDef = (layout?: string, key?: string) => looksFor(layout).find((x) => x.key === key);
export const lookOk = (s: any, key?: string) => { const d = lookDef(s?.layout, key); return !!d && (!d.ok || d.ok(s)); };

const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/**
 * 장면마다 look · tone 확정. AI 가 고른 것이 내용에 맞으면 그대로, 아니면 영상마다 다르게(씨앗 = 콘텐츠 id) 채움.
 * 지키는 것: 같은 모양이 한 영상에 두 번 나오지 않게(목록이 남아 있는 한) · 같은 바탕이 세 장면 이어지지 않게
 */
export function assignLooks<T extends { layout?: string; look?: string; tone?: string; media?: any }>(scenes: T[], seed: string): T[] {
  const used = new Map<string, number>(); const tones: string[] = [];
  return scenes.map((s, i) => {
    const all = looksFor(s.layout);
    if (!all.length) { tones.push('night'); return s; }
    const layout = s.layout === 'hook' ? 'breaking' : String(s.layout);
    const count = (k: string) => used.get(`${layout}:${k}`) || 0;
    const fit = all.filter((d) => !d.ok || d.ok(s));
    const least = Math.min(...fit.map((d) => count(d.key)));
    // AI 가 고르지 않았으면 기본 모양은 맨 나중에
    const free = fit.filter((d) => !d.auto || d.auto(s));
    const low = Math.min(...free.map((d) => count(d.key)));
    const fresh = free.filter((d) => count(d.key) === low);
    const pool = fresh.some((d) => d.key !== 'basic') ? fresh.filter((d) => d.key !== 'basic') : fresh;
    const want = fit.find((d) => d.key === s.look);
    const h = hash(`${seed}:${i}:${layout}`);
    const d = want && count(want.key) <= Math.max(least, low) ? want : pool[h % pool.length];
    used.set(`${layout}:${d.key}`, count(d.key) + 1);
    const run = (x: string) => tones.length >= 2 && tones[i - 1] === x && tones[i - 2] === x;
    // 자료 영상이 깔린 장면은 글자가 읽히게 어두운 바탕만
    const can = (s.media?.url ? (['night', 'ink'] as Tone[]) : d.tones).filter((x) => !run(x));
    const list = can.length ? can : (['night', 'ink', 'brand'] as Tone[]).filter((x) => !run(x));
    const tone = list.includes(s.tone as Tone) ? (s.tone as Tone) : list[(h >>> 8) % list.length];
    tones.push(tone);
    return { ...s, look: d.key, tone };
  });
}

/** 기획 · 디자인 지시문: 고를 수 있는 화면 구성 */
export function looksGuide(byRole?: Record<string, string>): string {
  const inv = Object.entries(byRole || {});
  return `화면 구성(look)과 바탕(tone) — 장면마다 하나씩 고릅니다. 내용이 모양을 정합니다: 같은 모양을 반복하지 말고, 그 장면의 말이 가장 잘 보이는 것으로.
${Object.entries(LOOKS).map(([l, ds]) => `- ${inv.find(([, v]) => v === l)?.[0] || l}: ${ds.map((d) => `${d.key}(${d.label} — ${d.when})`).join(' · ')}`).join('\n')}
- tone: ${TONES.map(([k, v]) => `${k} ${v}`).join(' · ')}. 밝은 바탕과 어두운 바탕을 섞어 장면이 넘어가는 것이 느껴지게, 같은 바탕은 두 장면까지만.
- 크게 보이는 글은 장면당 하나. 나머지 글은 줄이고 여백을 남깁니다.`;
}
