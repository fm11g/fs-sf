'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * 영상 편집기 — 장면(슬라이드) 문구 입력.
 * 1) 슬라이드 종류마다 필요한 칸만, 그 종류에 맞는 이름 · 예시로 보여 줌 (인용이면 '인용 문장' · '말한 사람' …)
 * 2) 한글 입력 보호: 칸이 자기 글자를 들고 있다가 조합(IME)이 끝난 뒤에만 미리보기에 반영 → 글자가 끊기거나 커서가 튀지 않음
 * 3) 목록 · 비교 · 일정은 줄 단위 편집기 (줄 추가 · 삭제 · 순서)
 * 4) 종류를 바꾸면 쓰던 문구를 새 종류의 칸으로 옮겨 줌 (지우지 않음)
 */

/** 한글 조합 중에는 바깥(미리보기)을 건드리지 않는 입력칸 */
export function TextIn({ value, onCommit, multiline, rows = 2, placeholder, style, maxLength }: {
  value: string | undefined; onCommit: (v: string) => void; multiline?: boolean; rows?: number; placeholder?: string; style?: React.CSSProperties; maxLength?: number;
}) {
  const [v, setV] = useState(value ?? '');
  const focused = useRef(false);
  const composing = useRef(false);
  const t = useRef<any>(null);
  const last = useRef(value ?? '');
  // 다른 장면을 고르거나 되돌리기로 값이 바뀌면 따라감 (입력 중이 아닐 때만)
  useEffect(() => { if (!focused.current && (value ?? '') !== v) { setV(value ?? ''); last.current = value ?? ''; } }, [value]);
  const commit = (x: string) => { clearTimeout(t.current); if (x !== last.current) { last.current = x; onCommit(x); } };
  const later = (x: string) => { clearTimeout(t.current); t.current = setTimeout(() => !composing.current && commit(x), 350); };
  const common = {
    value: v, placeholder, maxLength, style,
    onFocus: () => { focused.current = true; },
    onBlur: () => { focused.current = false; composing.current = false; commit(v); },
    onCompositionStart: () => { composing.current = true; clearTimeout(t.current); },
    onCompositionEnd: (e: any) => { composing.current = false; later(e.currentTarget.value); },
    onChange: (e: any) => { setV(e.target.value); if (!composing.current) later(e.target.value); },
  };
  return multiline ? <textarea className="txt" rows={rows} {...common} /> : <input {...common} />;
}

/** 여러 칸이 들어가는 항목 (label 로 감싸지 않음 — 클릭이 첫 칸으로 튀지 않게) */
function Box({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <div className="f sf-box"><span className="sf-l">{label}</span>{children}{hint && <span className="hint">{hint}</span>}</div>;
}

type Row = { a: string; b: string };
const toRows = (items: string[] | undefined, two: boolean): Row[] => (items || []).map((x) => { const i = String(x).indexOf('|'); return two && i >= 0 ? { a: x.slice(0, i), b: x.slice(i + 1) } : { a: two ? '' : String(x), b: two ? String(x) : '' }; });
const fromRows = (rows: Row[], two: boolean) => rows.map((r) => (two ? (r.a.trim() ? `${r.a.trim()}|${r.b.trim()}` : r.b.trim()) : r.a.trim())).filter(Boolean);

/** 줄 단위 편집기 — 목록(한 칸) · 비교 · 일정(두 칸) */
function Rows({ items, two, labels, ph, min = 1, max = 6, fixed, onCommit }: {
  items: string[] | undefined; two: boolean; labels: [string, string?]; ph: [string, string?][]; min?: number; max?: number; fixed?: number; onCommit: (items: string[]) => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => { const r = toRows(items, two); while (r.length < (fixed || min)) r.push({ a: '', b: '' }); return r; });
  const key = JSON.stringify(items || []);
  const mine = useRef(key);
  useEffect(() => { if (key !== mine.current) { const r = toRows(items, two); while (r.length < (fixed || min)) r.push({ a: '', b: '' }); setRows(r); mine.current = key; } }, [key]);
  const push = (r: Row[]) => { setRows(r); const out = fromRows(r, two); mine.current = JSON.stringify(out); onCommit(out); };
  const set = (i: number, k: 'a' | 'b', v: string) => push(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="sf-rows">
      <div className={`sf-rh ${two ? 'two' : ''}`}><span>{labels[0]}</span>{two && <span>{labels[1]}</span>}</div>
      {rows.map((r, i) => (
        <div key={i} className={`sf-row ${two ? 'two' : ''}`}>
          {two && <TextIn value={r.a} onCommit={(v) => set(i, 'a', v)} placeholder={(ph[i] || ph[ph.length - 1])[0]} />}
          <TextIn value={two ? r.b : r.a} onCommit={(v) => set(i, two ? 'b' : 'a', v)} placeholder={two ? (ph[i] || ph[ph.length - 1])[1] : (ph[i] || ph[ph.length - 1])[0]} />
          {!fixed && (
            <span className="sf-ra">
              <button type="button" title="위로" disabled={i === 0} onClick={() => { const n = [...rows]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; push(n); }}>▲</button>
              <button type="button" title="줄 삭제" disabled={rows.length <= min} onClick={() => push(rows.filter((_, j) => j !== i))}>✕</button>
            </span>
          )}
        </div>
      ))}
      {!fixed && rows.length < max && <button type="button" className="sf-add" onClick={() => setRows([...rows, { a: '', b: '' }])}>＋ 줄 추가</button>}
    </div>
  );
}

/** 슬라이드 종류별 칸 · 이름 · 예시 */
type F = { tag?: string; kicker?: [string, string]; headline: [string, string, number?]; sub?: [string, string]; source?: boolean; value?: boolean; emphasis?: string; cta?: boolean; items?: 'list' | 'compare' | 'timeline' | 'document' };
export const FORM: Record<string, F> = {
  breaking: { tag: '속보', kicker: ['기관명', '예: 중소벤처기업진흥공단'], headline: ['큰 제목 (2줄까지 · 줄바꿈 가능)', '예: 제조업 시설자금\n최대 60억 지원'], sub: ['대상 한 줄', '예: 연매출 5억 이상 제조업 대상'], emphasis: '노란색으로 강조할 숫자 · 단어 (예: 60억)', source: true },
  hook: { tag: '속보', kicker: ['기관명', '예: 중소벤처기업진흥공단'], headline: ['큰 제목', '예: 제조업 시설자금 최대 60억'], sub: ['대상 한 줄', '예: 연매출 5억 이상 제조업'], emphasis: '강조할 숫자 · 단어', source: true },
  headline: { kicker: ['분류 (부처 · 정책)', '예: 중소벤처기업부 · 정책'], headline: ['기사 제목 (2줄까지)', '예: 제조업 설비투자\n정책자금 확대된다'], sub: ['요약 한 줄', '예: 하반기 시설자금 예산이 늘어 신청 문턱이 낮아졌습니다'], source: true },
  document: { tag: '공고', kicker: ['공고 번호', '예: 제2026-112호'], headline: ['공고 제목 (2줄까지)', '예: 2026 신시장진출지원자금\n시설자금 공고'], items: 'document', emphasis: '형광펜 칠할 단어 (그 단어가 든 줄에 형광펜 · 비우면 첫 두 줄)', source: true },
  stat: { kicker: ['무엇의 숫자인지', '예: 기업당 지원 한도'], headline: ['짧은 제목', '예: 시설자금 최대 한도'], value: true, sub: ['조건 한 줄', '예: 운전자금은 별도 한도 적용'], source: true },
  list: { kicker: ['작은 머리말', '예: 핵심 요약'], headline: ['제목', '예: 꼭 알아야 할 3가지'], items: 'list', emphasis: '노란색으로 강조할 숫자 · 단어 (예: 60억)' },
  compare: { headline: ['제목', '예: 일반 대출과 차이'], items: 'compare' },
  quote: { headline: ['인용 문장 (2줄까지 · 따옴표는 자동)', '예: 설비 투자 기업을\n우선 지원하겠다'], sub: ['말한 사람 · 출처 (앞에 — 가 자동으로 붙음)', '예: 중소벤처기업진흥공단 보도자료'] },
  timeline: { headline: ['제목', '예: 접수 일정'], items: 'timeline' },
  cta: { kicker: ['작은 머리말', '예: 신청 방법'], headline: ['제목 (2줄까지)', '예: 내 조건으로\n가능한지 확인'], cta: true, sub: ['아래 안내 한 줄', '예: 상담은 무료 · 승인은 기관 심사로 결정'] },
  footage: { kicker: ['작은 머리말', '예: 현장'], headline: ['자료화면 위 제목', '예: 스마트공장 설비 교체 현장'], sub: ['설명 한 줄', ''], source: true },
};

/** 종류를 바꿀 때 문구 옮기기 — 쓰던 글은 지우지 않고 새 칸에 맞게 */
export function convertLayout(s: any, to: string) {
  const from = s.layout;
  if (from === to) return;
  const items: string[] = Array.isArray(s.items) ? s.items.filter(Boolean) : [];
  const plain = (x: string) => (x.includes('|') ? x.split('|').slice(1).join('|').trim() : x);
  s.layout = to;
  if (to === 'quote') {
    // 인용의 부제 = 말한 사람. 원래 부제(조건 · 요약)는 보관했다가 다른 종류로 돌아가면 되살림
    if (!s.headline && s.sub) { s.headline = s.sub; s.sub = undefined; }
    if (!s.headline && items[0]) s.headline = plain(items[0]);
    if (s.sub) s._sub = s.sub;
    s.sub = s.source || s.kicker || undefined;
  } else if (from === 'quote' && s._sub != null) {
    if (!s.sub || s.sub === s.source || s.sub === s.kicker) s.sub = s._sub;
    delete s._sub;
  }
  if (to === 'compare' && !items.some((x) => x.includes('|'))) s.items = [`일반 대출|${plain(items[0] || '')}`, `정책자금|${plain(items[1] || '')}`];
  if (to === 'timeline' && !items.some((x) => /^\d{1,2}[./]\d{1,2}\|/.test(x))) s.items = items.length ? items.map((x, i) => `${i === items.length - 1 ? '마감' : `0${i + 1}`}|${plain(x)}`) : ['MM.DD|접수 시작', 'MM.DD|접수 마감'];
  if ((to === 'list' || to === 'document') && items.some((x) => x.includes('|'))) s.items = items.map((x) => { const [a, ...b] = x.split('|'); return b.length ? `${a}: ${b.join('|')}` : x; });
  if ((to === 'list' || to === 'document') && !items.length && s.sub) s.items = [s.sub];
  if (to === 'stat' && !s.value) { const m = String(s.headline || '').match(/(\d[\d,.]*)\s*(조|억|천만|만)?\s*(원|%|배)?/); if (m) { s.value = m[1]; s.unit = [m[2], m[3]].filter(Boolean).join(' ') || s.unit; } }
  if (to === 'document' && !s.tag) s.tag = '공고';
  if ((to === 'breaking' || to === 'hook') && !s.tag) s.tag = '속보';
  if (from === 'document' && s.tag === '공고' && to !== 'document') s.tag = to === 'breaking' ? '속보' : undefined;
  if (from === 'breaking' && s.tag === '속보' && to === 'document') s.tag = '공고';
}

export default function SceneForm({ g, news, setScene }: { g: any; news: boolean; setScene: (fn: (s: any) => void) => void }) {
  const f = FORM[g.layout] || FORM.headline;
  const set = (k: string) => (v: string) => setScene((s) => { s[k] = v || undefined; });
  const emp = (g.emphasis || []).join(', ');
  return (
    <div className="sf">
      {(f.tag || f.kicker) && (
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {f.tag && news && <Box label="태그"><TextIn value={g.tag} onCommit={set('tag')} placeholder={f.tag} style={{ width: 90 }} /></Box>}
          {f.kicker && news && <Box label={f.kicker[0]}><TextIn value={g.kicker} onCommit={set('kicker')} placeholder={f.kicker[1]} style={{ minWidth: 180 }} /></Box>}
        </div>
      )}
      {f.value && (
        <div className="row">
          <Box label="숫자 (숫자만)"><TextIn value={g.value} onCommit={(v) => setScene((s) => { s.value = v; })} placeholder="예: 60" style={{ width: 110 }} /></Box>
          <Box label="단위"><TextIn value={g.unit} onCommit={(v) => setScene((s) => { s.unit = v; })} placeholder="예: 억 원" style={{ width: 90 }} /></Box>
        </div>
      )}
      <Box label={f.headline[0]}><TextIn multiline rows={2} value={g.headline} onCommit={(v) => setScene((s) => { s.headline = v; })} placeholder={f.headline[1]} /></Box>
      {f.items === 'list' && <Box label="목록 (한 줄 = 한 항목 · '머리말: 내용' 형식 권장)"><Rows items={g.items} two={false} labels={['항목']} ph={[['예: 대상: 연매출 5억 이상 제조업'], ['예: 한도: 시설자금 최대 60억'], ['예: 마감: 11월 28일 18시']]} max={5} onCommit={(it) => setScene((s) => { s.items = it; })} /></Box>}
      {f.items === 'document' && <Box label="공고 요약 줄 (3~4줄)"><Rows items={g.items} two={false} labels={['공고문 한 줄']} ph={[['예: 지원 대상: 업력 3년 이상 제조업'], ['예: 지원 한도: 기업당 최대 60억 원'], ['예: 금리: 정책자금 기준금리 연동'], ['예: 접수: 11.20 ~ 11.28']]} max={5} onCommit={(it) => setScene((s) => { s.items = it; })} /></Box>}
      {f.items === 'compare' && <Box label="비교 두 칸 (아래 칸이 파랗게 강조)"><Rows items={g.items} two labels={['칸 이름', '내용']} ph={[['일반 대출', '예: 담보·신용 위주, 한도 제한'], ['정책자금', '예: 정부 보증, 장기 저금리']]} fixed={2} onCommit={(it) => setScene((s) => { s.items = it; })} /></Box>}
      {f.items === 'timeline' && <Box label="일정 (마지막 줄 = 마감 · 빨간 점)"><Rows items={g.items} two labels={['날짜', '내용']} ph={[['예: 11.20', '예: 온라인 접수 시작'], ['예: 11.24', '예: 서류 보완 기간'], ['예: 11.28', '예: 접수 마감 (18시)']]} min={2} max={5} onCommit={(it) => setScene((s) => { s.items = it; })} /></Box>}
      {f.sub && <Box label={f.sub[0]}><TextIn multiline rows={2} value={g.sub} onCommit={set('sub')} placeholder={f.sub[1]} /></Box>}
      {f.cta && <Box label="버튼 문구"><TextIn value={g.cta} onCommit={set('cta')} placeholder={news ? '예: 고정 댓글 링크에서 30초 확인' : '👇 고정 댓글 · 프로필 링크'} /></Box>}
      {f.emphasis && <Box label={f.emphasis}><TextIn value={emp} onCommit={(v) => setScene((s) => { s.emphasis = v.split(',').map((x) => x.trim()).filter(Boolean); })} placeholder="쉼표로 여러 개" /></Box>}
      {f.source && news && <Box label="출처 (숫자가 나오면 꼭 · 기관 + 문서명)"><TextIn value={g.source} onCommit={set('source')} placeholder="예: 중진공 2026년 시설자금 공고" /></Box>}
    </div>
  );
}
