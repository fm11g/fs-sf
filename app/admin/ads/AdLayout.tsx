'use client';
import { fontDef, nearestWeight, VIDEO_FONTS } from '@/lib/fonts';
import { AD_PARTS, clone, LAYOUT_BASE, safeLayout, type AdPart, type AdRole, type AdSpec } from '@/worker/video/ad-core';

const ROLES: [AdRole, string, 'title' | 'body'][] = [['title', '제목', 'title'], ['cap', '자막', 'body'], ['low', '하단 자막바', 'body'], ['panel', '카드 · 막대 안 글자', 'body'], ['logo', '회사명', 'title'], ['notes', '하단 안내', 'body']];
const W: Record<number, string> = { 100: '가장 얇게', 200: '아주 얇게', 300: '얇게', 400: '보통', 500: '중간', 600: '조금 굵게', 700: '굵게', 800: '아주 굵게', 900: '가장 굵게' };

/** 위치 · 크기 · 글자 — 미리보기에서 끌어서 옮기고, 여기서 미세 조정 */
export default function AdLayout({ spec, work, part, setPart, edit }: { spec: AdSpec; work: boolean; part: AdPart; setPart: (p: AdPart) => void; edit: (f: (s: AdSpec) => void) => void }) {
  const l = spec.layout[part], pos = (p: Partial<typeof l>) => edit((s) => { Object.assign(s.layout[part], p); });
  const num = (label: string, v: number, lo: number, hi: number, step: number, on: (n: number) => void, unit = '') => (
    <label className="af"><span>{label}</span><div className="row" style={{ flexWrap: 'nowrap', gap: 8 }}><input type="range" min={lo} max={hi} step={step} value={v} onChange={(e) => on(Number(e.target.value))} style={{ flex: 1 }} /><input type="number" aria-label={`${label} 숫자`} min={lo} max={hi} step={step} value={v} onChange={(e) => on(Number(e.target.value) || 0)} style={{ width: 76 }} />{unit}</div></label>
  );
  return (
    <>
      <fieldset className="card ad-form" disabled={!work}>
        <h2>위치와 크기</h2>
        <p className="mute" style={{ margin: 0 }}>왼쪽 미리보기에서 네모를 끌어 옮기세요. 붉은 부분은 릴스 광고에서 앱 화면에 가려질 수 있는 영역입니다.</p>
        <div className="row"><button type="button" className="pri" onClick={() => edit((s) => { s.layout = safeLayout(s); })}>유튜브 · 인스타 안전 배치</button><button type="button" onClick={() => edit((s) => { s.layout = clone(LAYOUT_BASE); })}>기본 배치</button></div>
        <div className="row">{AD_PARTS.map(([k, n]) => <button type="button" key={k} className={part === k ? 'pri' : ''} onClick={() => setPart(k)}>{n}</button>)}</div>
        {num('좌우', l.x, -540, 540, 1, (x) => pos({ x }), 'px')}
        {num('위아래', l.y, -1200, 1200, 1, (y) => pos({ y }), 'px')}
        {num('크기', Math.round(l.s * 100), 30, 200, 1, (s) => pos({ s: Math.max(0.3, s / 100) }), '%')}
        <div className="row"><button type="button" onClick={() => pos({ x: 0 })}>좌우 가운데</button><button type="button" onClick={() => pos({ x: 0, y: 0, s: 1 })}>이 요소만 처음 위치로</button></div>
      </fieldset>
      <fieldset className="card ad-form" disabled={!work}>
        <h2>글자</h2>
        {ROLES.map(([k, n, base]) => { const t = spec.type[k], f = t.f || spec.font[base], ws = fontDef(f)?.weights || [400, 700]; return (
          <div key={k} style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
            <b>{n}</b>
            <div className="ad-r">
              <label className="af"><span>폰트</span><select value={t.f} onChange={(e) => edit((s) => { s.type[k].f = e.target.value; })}><option value="">기본 ({fontDef(spec.font[base])?.kind.split(' — ')[0]})</option>{VIDEO_FONTS.map((x) => <option key={x.name} value={x.name}>{x.kind.split(' — ')[0]}</option>)}</select></label>
              {k !== 'panel' && <label className="af"><span>굵기</span><select disabled={ws.length < 2} value={nearestWeight(f, t.w)} onChange={(e) => edit((s) => { s.type[k].w = Number(e.target.value); })}>{ws.map((w) => <option key={w} value={w}>{W[w]}</option>)}</select></label>}
            </div>
            {k === 'title' && spec.title.map((x, i) => (x.t ? <div key={i}>{num(`${i + 1}번째 줄 크기`, x.s, 40, 170, 1, (v) => edit((s) => { s.title[i].s = v; }))}</div> : null))}
            {k === 'cap' && num('크기', spec.cap.s, 28, 72, 1, (v) => edit((s) => { s.cap.s = v; }))}
            {k === 'low' && num('크기', t.s, 20, 80, 1, (v) => edit((s) => { s.type.low.s = v; }))}
            {k === 'notes' && num('크기', t.s, 16, 60, 1, (v) => edit((s) => { s.type.notes.s = v; }))}
            {k === 'panel' && num('크기', Math.round(t.s * 100), 50, 180, 1, (v) => edit((s) => { s.type.panel.s = v / 100; }), '%')}
            {k === 'logo' && num('크기', spec.logo.s, 30, 150, 1, (v) => edit((s) => { s.logo.s = v; }))}
          </div>); })}
        {num('글자 간격 (전체)', spec.ls, -10, 15, 0.5, (v) => edit((s) => { s.ls = v; }))}
        <p className="mute" style={{ margin: 0 }}>칸보다 긴 글자는 넘치지 않게 자동으로 줄어듭니다.</p>
      </fieldset>
    </>
  );
}
