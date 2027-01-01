import React from 'react';
import { bigNumber, lookOk, splitLabel } from '../../lib/looks';
import { Emph, alpha, countText, elT, font, fw, isLight, prog, tint, type ElKey, type SceneProps, type ShortProps, type Theme } from './common';

/**
 * 화면 구성(look) — 같은 내용 종류를 다르게 앉히는 방법 (목록 · 고르는 기준: lib/looks.ts)
 * 원칙: 크게 보이는 것은 하나 · 나머지는 작고 조용하게 · 선은 가늘게 · 왼쪽 기준선 · 글자 크기는 폭에 맞춰 자동으로
 */
export function toned(p: ShortProps, tone?: string): ShortProps {
  const b = p.theme;
  if (!tone || tone === 'night') return p;
  const t: Partial<Theme> = tone === 'paper'
    ? { bg: '#F4F0E7', bg2: '#ECE6D9', text: '#151A22', sub: '#5A6270', line: 'rgba(21,26,34,0.18)', surface: '#FFFFFF', ink: '#151A22' }
    : tone === 'brand'
      ? { bg: tint(b.accent, -0.28), bg2: tint(b.accent, -0.52), accent: tint(b.accent, -0.66), text: '#FFFFFF', sub: '#D5E0F5', line: 'rgba(255,255,255,0.26)' }
      : { bg: '#0B0C0F', bg2: '#131418', text: '#F7F5F0', sub: '#A5A8AF', line: 'rgba(255,255,255,0.18)' };
  return { ...p, theme: { ...b, ...t }, chrome: { ...(p.chrome || {}), glow: tone === 'brand' ? 0 : tone === 'ink' ? 0.05 : p.chrome?.glow } };
}

/** 글자 폭 어림 (em) → 폭에 맞는 글자 크기 */
const em = (t: string) => [...t].reduce((n, c) => n + (/[가-힣ㄱ-ㅎ]/.test(c) ? 0.9 : /\s/.test(c) ? 0.25 : /[A-Z%]/.test(c) ? 0.72 : /[.,:·'"]/.test(c) ? 0.28 : 0.6), 0);
export const fitSize = (ls: string[], w: number, max: number, min = 40) => Math.max(min, Math.min(max, w / Math.max(0.1, ...ls.map(em))));
const WIDE = 912; // 72 ~ 984

export function renderLook({ s, p, t, k }: { s: SceneProps; p: ShortProps; t: number; k: number }): React.ReactNode | null {
  const layout = s.layout === 'hook' ? 'breaking' : s.layout;
  const look = s.look;
  if (!look || look === 'basic' || !lookOk({ ...s, layout }, look)) return null;
  const th = { surface: '#FFFFFF', ink: '#0E1726', alert: '#D6282E', line: 'rgba(255,255,255,.16)', ...p.theme } as Required<Theme>;
  const E = s.els || {};
  const show = (key: ElKey) => !E[key]?.hidden;
  const light = isLight(th.bg);
  const acc = light ? th.accent : tint(th.accent, s.tone === 'brand' ? 0.75 : 0.45);
  const hot = light ? th.alert : p.caption?.highlight || '#FFD54A';
  const TF = p.fonts.title, BF = p.fonts.body, NF = p.fonts.number || TF, SF = 'Noto Serif KR';
  const TW = p.fonts.titleWeight ?? 800;
  const sc = p.scale;
  const ls = String(s.headline || '').split('\n').filter((x) => x.trim());
  const its = (s.items || []).filter(Boolean);
  const st = (key: ElKey, size: number, color: string, o: React.CSSProperties = {}, f = BF, w = 600): React.CSSProperties => {
    const e = E[key] || {};
    return { ...o, fontSize: size * k, color: e.color || color, fontFamily: font(e.font || f), fontWeight: fw(e.font || f, e.weight ?? w), lineHeight: e.lineHeight ?? o.lineHeight ?? 1.3, letterSpacing: e.letterSpacing != null ? `${e.letterSpacing}em` : o.letterSpacing ?? '-0.02em', textAlign: e.align || o.textAlign, wordBreak: 'keep-all', whiteSpace: 'pre-line', transform: [elT(e, k), o.transform].filter(Boolean).join(' ') || undefined };
  };
  const up = (at: number, d = 24): React.CSSProperties => { const e = prog(t, at, 0.5, 'expo'); return { opacity: e, transform: `translateY(${(1 - e) * d * k}px)` }; };
  const Rise = ({ at, children, style }: { at: number; children: React.ReactNode; style?: React.CSSProperties }) => { const e = prog(t, at, 0.5, 'expo'); return <div style={{ overflow: 'hidden', paddingBottom: 6 * k, ...style }}><div style={{ transform: `translateY(${(1 - e) * 104}%)` }}>{children}</div></div>; };
  const Rule = ({ at = 0.3, w = '100%', h = 2, color = th.line, m = '' }: { at?: number; w?: string | number; h?: number; color?: string; m?: string }) => <div style={{ width: w, height: Math.max(1, h * k), background: color, margin: m, transform: `scaleX(${prog(t, at, 0.6, 'expo')})`, transformOrigin: 'left' }} />;
  const Small = ({ at = 0.1, color = th.sub }: { at?: number; color?: string }) => (s.kicker && show('kicker') ? <div style={{ ...st('kicker', 33, color, { letterSpacing: '0.01em' }, BF, 700), opacity: prog(t, at, 0.4) }}>{s.kicker}</div> : null);
  const Sub = ({ at = 0.6, size = 42, color = th.sub, mt = 30 }: { at?: number; size?: number; color?: string; mt?: number }) => (s.sub && show('sub') ? <div style={{ marginTop: mt * k, ...up(at) }}><div style={st('sub', size * sc.body, color, { lineHeight: 1.5, letterSpacing: '-0.01em' }, BF, 500)}>{s.sub}</div></div> : null);
  const Src = ({ color = th.sub, mt = 38 }: { color?: string; mt?: number }) => (s.source && p.chrome?.source !== false && show('source') ? <div style={{ ...st('source', 26, color, { letterSpacing: '0' }, BF, 500), marginTop: mt * k, opacity: prog(t, 0.8, 0.4) * 0.9 }}>출처 · {s.source}</div> : null);
  const Head = ({ max = 84, w = WIDE, at = 0.08, color = th.text, f = TF, wt = TW, mark = hot, lh = 1.2 }: { max?: number; w?: number; at?: number; color?: string; f?: string; wt?: number; mark?: string; lh?: number }) => (show('headline') && ls.length ? (
    <div style={st('headline', fitSize(ls, w, max) * sc.title, color, { lineHeight: lh, letterSpacing: '-0.03em' }, f, wt)}>{ls.map((l, i) => <Rise key={i} at={at + i * 0.1}><Emph text={l} words={s.emphasis} color={mark} /></Rise>)}</div>
  ) : null);
  const Tag = ({ at = 0 }: { at?: number }) => (s.tag && show('tag') ? <span style={{ ...st('tag', 32, '#fff', { letterSpacing: '0.01em' }, BF, 800), background: E.tag?.bg || th.alert, padding: `${8 * k}px ${18 * k}px`, clipPath: `inset(0 ${(1 - prog(t, at, 0.3)) * 100}% 0 0)` }}>{s.tag}</span> : null);
  const TagRow = () => (s.tag || s.kicker ? <div style={{ display: 'flex', gap: 18 * k, alignItems: 'center', marginBottom: 34 * k }}><Tag /><Small at={0.15} /></div> : null);

  switch (`${layout}.${look}`) {
    // ── 첫 장면 ──
    case 'breaking.numeral': {
      const n = bigNumber(s); const size = fitSize([n], WIDE - 10, 400, 150);
      return <>
        <TagRow />
        <div style={{ fontFamily: font(NF), fontWeight: fw(NF, 900), fontSize: size * sc.title * k, lineHeight: 0.98, letterSpacing: '-0.055em', color: hot, whiteSpace: 'nowrap', marginLeft: -size * 0.03 * k, ...up(0.05, 60) }}>{countText(n, prog(t, 0.05, 0.7))}</div>
        <Rule at={0.35} h={3} color={th.text} m={`${34 * k}px 0 ${32 * k}px`} />
        <Head max={82} at={0.35} mark={th.text} /><Sub at={0.7} mt={22} /><Src />
      </>;
    }
    case 'breaking.full':
    case 'cta.full': {
      const cta = layout === 'cta';
      return <>
        {cta ? <div style={{ marginBottom: 30 * k }}><Small /></div> : <TagRow />}
        {show('headline') && <div style={{ transform: elT(E.headline, k) }}>{ls.map((l, i) => {
          const last = i === ls.length - 1; const size = fitSize([l], WIDE - 6, cta ? 158 : 190, 78) * sc.title;
          return <Rise key={i} at={0.05 + i * 0.16}><div style={{ fontFamily: font(E.headline?.font || TF), fontWeight: fw(E.headline?.font || TF, E.headline?.weight ?? 900), fontSize: size * k, lineHeight: 1.1, letterSpacing: '-0.045em', color: E.headline?.color || (last && !(s.emphasis || []).some(Boolean) ? hot : th.text), whiteSpace: 'nowrap' }}><Emph text={l} words={s.emphasis} color={hot} /></div></Rise>;
        })}</div>}
        {cta && show('cta') && <div style={{ marginTop: 46 * k, ...up(0.5) }}><Rule at={0.45} h={3} color={th.text} /><div style={{ ...st('cta', 50 * sc.body, th.text, {}, BF, 800), display: 'flex', justifyContent: 'space-between', gap: 20 * k, padding: `${30 * k}px 0` }}><span>{s.cta || '고정 댓글에서 확인'}</span><span style={{ color: hot, transform: `translateY(${Math.sin(t * 5) * 6 * k}px)` }}>↓</span></div><Rule at={0.55} /></div>}
        <Sub at={0.65} mt={cta ? 24 : 34} /><Src />
      </>;
    }
    case 'breaking.band': {
      const [a, b] = ls; const sz = fitSize([b], WIDE - 20, 128, 70) * sc.title; const e = prog(t, 0.4, 0.5, 'expo');
      return <>
        <TagRow />
        {show('headline') && <div style={{ transform: elT(E.headline, k) }}>
          <Rise at={0.08}><div style={{ fontFamily: font(TF), fontWeight: fw(TF, 700), fontSize: fitSize([a], WIDE, 88) * sc.title * k, lineHeight: 1.2, letterSpacing: '-0.03em', color: th.text }}>{a}</div></Rise>
          <div style={{ position: 'relative', margin: `${30 * k}px ${-96 * k}px 0 ${-72 * k}px`, padding: `${34 * k}px ${72 * k}px ${40 * k}px`, background: light ? th.accent : th.alert, clipPath: `inset(0 ${(1 - e) * 100}% 0 0)` }}>
            <div style={{ fontFamily: font(TF), fontWeight: fw(TF, 900), fontSize: sz * k, lineHeight: 1.1, letterSpacing: '-0.04em', color: '#fff', whiteSpace: 'nowrap' }}><Emph text={b} words={s.emphasis} color="#FFE07A" /></div>
          </div>
        </div>}
        <Sub at={0.75} mt={36} /><Src />
      </>;
    }
    // ── 설명 ──
    case 'headline.editorial': return <>
      <Rule at={0} h={8} color={th.text} />
      <div style={{ display: 'flex', justifyContent: 'space-between', padding: `${20 * k}px 0 ${64 * k}px` }}><Small color={th.text} at={0.15} /></div>
      <Head max={112} f={light ? SF : TF} wt={light ? 900 : TW} at={0.15} mark={th.alert === hot ? th.alert : hot} lh={1.24} />
      {s.sub && show('sub') && <div style={{ marginTop: 54 * k, marginLeft: 150 * k }}><Rule at={0.5} /><Sub at={0.6} mt={26} size={42} color={light ? '#3B424E' : th.sub} /></div>}
      <Src mt={48} />
    </>;
    case 'headline.strike': {
      const [a, b] = ls; const cut = prog(t, 0.65, 0.35);
      return <>
        <div style={{ marginBottom: 40 * k }}><Small /></div>
        {show('headline') && <div style={{ transform: elT(E.headline, k) }}>
          <div style={{ display: 'inline-block', position: 'relative', fontFamily: font(TF), fontWeight: fw(TF, 600), fontSize: fitSize([a], WIDE - 20, 84) * sc.title * k, letterSpacing: '-0.03em', color: th.sub, opacity: prog(t, 0.05, 0.3) * (1 - 0.35 * cut) }}>{a}<span style={{ position: 'absolute', left: -8 * k, right: -8 * k, top: '54%', height: 7 * k, background: th.alert, transform: `scaleX(${cut})`, transformOrigin: 'left' }} /></div>
          <div style={{ marginTop: 34 * k, fontFamily: font(TF), fontWeight: fw(TF, 900), fontSize: fitSize([b], WIDE - 10, 148, 74) * sc.title * k, lineHeight: 1.12, letterSpacing: '-0.045em', color: th.text, ...up(0.95, 50) }}><Emph text={b} words={s.emphasis} color={hot} /></div>
        </div>}
        <Sub at={1.2} mt={40} /><Src />
      </>;
    }
    // ── 조건 · 체크 ──
    case 'document.check': return <>
      <TagRow /><Head max={92} />
      <div style={{ marginTop: 46 * k, transform: elT(E.items, k) }}>{its.slice(0, 5).map((it, i) => {
        const at = 0.35 + i * 0.22; const d = prog(t, at + 0.12, 0.35);
        return <div key={i}><Rule at={at - 0.1} /><div style={{ display: 'flex', gap: 28 * k, alignItems: 'flex-start', padding: `${27 * k}px 0`, ...up(at) }}>
          <svg width={50 * k} height={50 * k} viewBox="0 0 50 50" style={{ flex: 'none', marginTop: 4 * k }}><path d="M8 27 L20 39 L43 12" fill="none" stroke={light ? th.accent : hot} strokeWidth="7" strokeDasharray="60" strokeDashoffset={60 * (1 - d)} /></svg>
          <span style={st('items', 47 * sc.body, th.text, { lineHeight: 1.38 }, BF, 600)}><Emph text={it} words={s.emphasis} color={light ? th.alert : hot} /></span></div></div>;
      })}<Rule at={0.9} /></div><Src />
    </>;
    case 'document.tiles': {
      const v = its.slice(0, 4).map(splitLabel); const two = v.length >= 3 && v.every((x) => x.b.length <= 13);
      return <>
        <TagRow /><Head max={78} />
        <div style={{ marginTop: 44 * k, display: 'grid', gridTemplateColumns: two ? '1fr 1fr' : '1fr', gap: 3 * k, background: th.line, border: `${3 * k}px solid ${th.line}`, transform: elT(E.items, k) }}>{v.map((x, i) => (
          <div key={i} style={{ background: th.bg2, padding: `${30 * k}px ${30 * k}px ${34 * k}px`, gridColumn: two && v.length === 3 && i === 0 ? '1 / 3' : undefined }}><div style={up(0.3 + i * 0.14)}>
            <div style={{ fontFamily: font(BF), fontWeight: fw(BF, 600), fontSize: 29 * k, color: acc, marginBottom: 10 * k }}>{x.a}</div>
            <div style={st('items', (two ? 44 : 50) * sc.body, th.text, { lineHeight: 1.3 }, BF, 700)}><Emph text={x.b} words={s.emphasis} color={hot} /></div></div></div>
        ))}</div><Src />
      </>;
    }
    // ── 숫자 ──
    case 'stat.poster': {
      const v = String(s.value || ''); const size = fitSize([v], WIDE - 20, 460, 180) * sc.title;
      return <>
        <Small /><div style={{ marginTop: 14 * k }}><Head max={62} wt={700} /></div>
        {show('stat') && <div style={{ marginTop: 22 * k, transform: elT(E.stat, k) }}>
          <div style={{ fontFamily: font(E.stat?.font || NF), fontWeight: fw(NF, 900), fontSize: size * k, lineHeight: 0.92, letterSpacing: '-0.065em', color: E.stat?.color || (light ? th.accent : th.text), marginLeft: -size * 0.04 * k, whiteSpace: 'nowrap' }}>{s.motion === 'none' ? v : countText(v, prog(t, 0.1, 0.9))}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 26 * k, marginTop: 16 * k }}><span style={{ fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: 96 * k, letterSpacing: '-0.04em', color: light ? th.text : hot, whiteSpace: 'nowrap' }}>{s.unit}</span><div style={{ flex: 1 }}><Rule at={0.4} h={3} color={th.text} /></div></div>
        </div>}
        <Sub at={0.65} mt={28} /><Src />
      </>;
    }
    case 'stat.ticket': {
      const v = String(s.value || ''); const e = prog(t, 0, 0.55, 'expo');
      return <div style={{ position: 'relative', background: '#FBF9F4', color: '#151A22', transform: `translateY(${(1 - e) * 70 * k}px)`, opacity: e, boxShadow: `0 ${24 * k}px ${60 * k}px rgba(0,0,0,.32)` }}>
        <div style={{ padding: `${48 * k}px ${52 * k}px ${40 * k}px` }}><Small color="#5A6270" /><div style={{ marginTop: 10 * k }}><Head max={56} w={800} color="#151A22" mark={th.alert} wt={700} at={0.2} /></div></div>
        <div style={{ position: 'relative', borderTop: `${3 * k}px dashed rgba(21,26,34,.25)` }}>{[-1, 1].map((x) => <span key={x} style={{ position: 'absolute', top: -22 * k, [x < 0 ? 'left' : 'right']: -22 * k, width: 44 * k, height: 44 * k, borderRadius: '50%', background: th.bg }} />)}</div>
        <div style={{ padding: `${44 * k}px ${52 * k}px ${52 * k}px` }}>
          {show('stat') && <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 * k, whiteSpace: 'nowrap', transform: elT(E.stat, k) }}><span style={{ fontFamily: font(E.stat?.font || NF), fontWeight: fw(NF, 900), fontSize: fitSize([v], Math.max(300, 800 - em(s.unit || '') * 84), 250, 120) * k, lineHeight: 1, letterSpacing: '-0.055em', color: E.stat?.color || (s.tone === 'brand' ? tint(p.theme.accent, 0) : th.accent) }}>{countText(v, prog(t, 0.25, 0.9))}</span><span style={{ fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: 80 * k, letterSpacing: '-0.03em' }}>{s.unit}</span></div>}
          <Sub at={0.6} mt={22} color="#3B424E" /><Src color="#5A6270" mt={26} />
        </div>
      </div>;
    }
    // ── 목록 ──
    case 'list.cards': return <>
      <Small /><div style={{ marginTop: 12 * k }}><Head max={84} /></div>
      <div style={{ marginTop: 44 * k, display: 'grid', gap: 20 * k, transform: elT(E.items, k) }}>{its.slice(0, 4).map((it, i) => {
        const v = splitLabel(it); const e = prog(t, 0.3 + i * 0.18, 0.5, 'expo'); const r = i % 2;
        return <div key={i} style={{ marginLeft: (r ? 90 : 0) * k, marginRight: (r ? 0 : 90) * k, background: th.surface, color: th.ink, padding: `${30 * k}px ${36 * k}px`, opacity: e, transform: `translateX(${(1 - e) * (r ? 70 : -70) * k}px)`, boxShadow: `0 ${10 * k}px ${28 * k}px rgba(0,0,0,.16)` }}>
          {v.a && <div style={{ fontFamily: font(BF), fontWeight: fw(BF, 700), fontSize: 29 * k, color: p.theme.alert || th.alert, marginBottom: 6 * k }}>{v.a}</div>}
          <div style={st('items', 47 * sc.body, th.ink, { lineHeight: 1.32 }, BF, 700)}><Emph text={v.b} words={s.emphasis} color={th.alert} /></div></div>;
      })}</div><Src />
    </>;
    case 'list.ladder': return <>
      <Small /><div style={{ marginTop: 12 * k }}><Head max={88} /></div>
      <div style={{ marginTop: 40 * k, transform: elT(E.items, k) }}>{its.slice(0, 4).map((it, i) => (
        <div key={i} style={{ marginLeft: i * 66 * k }}><Rule at={0.3 + i * 0.2} h={i === its.length - 1 ? 6 : 3} color={i === its.length - 1 ? hot : th.text} /><div style={{ padding: `${20 * k}px 0 ${40 * k}px`, display: 'flex', gap: 24 * k, alignItems: 'baseline', ...up(0.4 + i * 0.2) }}>
          <span style={{ fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: 40 * k, color: i === its.length - 1 ? hot : th.sub }}>{i + 1}</span><span style={st('items', 49 * sc.body, th.text, { lineHeight: 1.34 }, BF, 700)}><Emph text={it.replace(/^✔\s*/, '')} words={s.emphasis} color={hot} /></span></div></div>
      ))}</div><Src mt={10} />
    </>;
    // ── 비교 ──
    case 'compare.side': {
      const v = its.slice(0, 2).map(splitLabel);
      return <>
        <Small /><div style={{ marginTop: 12 * k }}><Head max={84} /></div>
        <div style={{ marginTop: 46 * k, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 22 * k, transform: elT(E.items, k) }}>{v.map((x, i) => {
          const e = prog(t, 0.3 + i * 0.3, 0.55, 'expo'); const on = i === 1;
          return <div key={i} style={{ minHeight: 440 * k, padding: `${34 * k}px ${32 * k}px`, background: on ? (s.tone === 'brand' ? '#fff' : p.theme.accent) : 'transparent', border: `${3 * k}px solid ${on ? 'transparent' : th.line}`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', clipPath: `inset(${(1 - e) * 100}% 0 0 0)` }}>
            <span style={{ fontFamily: font(BF), fontWeight: fw(BF, 700), fontSize: 32 * k, color: on ? 'rgba(255,255,255,.86)' : th.sub }}>{x.a}</span>
            <span style={st('items', (x.b.length > 14 ? 46 : 54) * sc.body, on ? '#fff' : th.text, { lineHeight: 1.28 }, BF, 800)}>{x.b}</span></div>;
        })}</div><Src />
      </>;
    }
    case 'compare.flip': {
      const [a, b] = its.map(splitLabel); const cut = prog(t, 0.7, 0.35);
      const words = b.b.split(' '); const long = em(b.b) > 7.5; let l1 = b.b, l2 = '';
      if (long && words.length > 1) { let best = 1, bd = 99; for (let i = 1; i < words.length; i++) { const d = Math.abs(em(words.slice(0, i).join(' ')) - em(words.slice(i).join(' '))); if (d < bd) { bd = d; best = i; } } l1 = words.slice(0, best).join(' '); l2 = words.slice(best).join(' '); }
      const bl = [l1, l2].filter(Boolean);
      return <>
        <Small /><div style={{ marginTop: 10 * k }}><Head max={58} wt={700} color={th.sub} mark={th.sub} /></div>
        <div style={{ marginTop: 50 * k, transform: elT(E.items, k) }}>
          <div style={{ opacity: prog(t, 0.2, 0.35) * (1 - cut * 0.35) }}><div style={{ fontFamily: font(BF), fontWeight: fw(BF, 600), fontSize: 30 * k, color: th.sub, marginBottom: 8 * k }}>{a.a}</div><span style={{ position: 'relative', fontFamily: font(BF), fontWeight: fw(BF, 600), fontSize: fitSize([a.b], WIDE - 30, 60) * k, color: th.sub, letterSpacing: '-0.02em' }}>{a.b}<i style={{ position: 'absolute', left: -6 * k, right: -6 * k, top: '52%', height: 6 * k, background: th.alert, transform: `scaleX(${cut})`, transformOrigin: 'left' }} /></span></div>
          <div style={{ marginTop: 58 * k, ...up(1.0, 44) }}><div style={{ fontFamily: font(BF), fontWeight: fw(BF, 800), fontSize: 36 * k, color: light ? th.accent : hot, marginBottom: 12 * k }}>{b.a}</div>
            <div style={st('items', fitSize(bl, WIDE - 10, 128, 62) * sc.body, th.text, { lineHeight: 1.14, letterSpacing: '-0.045em' }, TF, 900)}>{bl.map((x, i) => <div key={i}>{x}</div>)}</div></div>
        </div><Src />
      </>;
    }
    // ── 말 ──
    case 'quote.letter': {
      const e = prog(t, 0, 0.6, 'expo');
      return <div style={{ background: '#FBF9F4', color: '#151A22', padding: `${70 * k}px ${60 * k}px ${56 * k}px`, transform: `translateY(${(1 - e) * 80 * k}px)`, opacity: e, boxShadow: `0 ${26 * k}px ${64 * k}px rgba(0,0,0,.34)` }}>
        <Head max={78} w={790} f={SF} wt={700} color="#151A22" mark={th.alert} at={0.25} lh={1.5} />
        <div style={{ marginTop: 54 * k }}><Rule at={0.6} w={90 * k} h={3} color="#151A22" /></div>
        {(s.sub || s.source) && show('sub') && <div style={{ marginTop: 24 * k, ...st('sub', 34, '#3B424E', { letterSpacing: '0' }, BF, 600), opacity: prog(t, 0.7, 0.4) }}>{s.sub || s.source}</div>}
      </div>;
    }
    case 'quote.margin': return <div style={{ display: 'flex', gap: 46 * k }}>
      <div style={{ width: 8 * k, flex: 'none', background: hot, transform: `scaleY(${prog(t, 0, 0.7, 'expo')})`, transformOrigin: 'top' }} />
      <div style={{ padding: `${30 * k}px 0` }}><Head max={96} w={840} f={SF} wt={700} at={0.2} lh={1.45} />
        {(s.sub || s.source) && show('sub') && <div style={{ marginTop: 56 * k, ...st('sub', 36, th.sub, { letterSpacing: '0' }, BF, 600), opacity: prog(t, 0.7, 0.4) }}>{s.sub || s.source}</div>}</div>
    </div>;
    // ── 일정 ──
    case 'timeline.calendar': {
      const v = its.map(splitLabel); const end = v[v.length - 1]; const [m, d] = end.a.split(/[./]/); const e = prog(t, 0.15, 0.55, 'expo');
      return <>
        <Head max={78} />
        <div style={{ marginTop: 40 * k, display: 'flex', gap: 44 * k, alignItems: 'stretch', transform: elT(E.items, k) }}>
          <div style={{ width: 390 * k, flex: 'none', background: '#fff', color: '#151A22', opacity: e, transform: `translateY(${(1 - e) * 60 * k}px)`, boxShadow: `0 ${20 * k}px ${50 * k}px rgba(0,0,0,.28)` }}>
            <div style={{ background: th.alert, color: '#fff', textAlign: 'center', padding: `${18 * k}px 0`, fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: 44 * k }}>{Number(m)}월</div>
            <div style={{ textAlign: 'center', fontFamily: font(NF), fontWeight: fw(NF, 900), fontSize: 236 * k, lineHeight: 1.16, letterSpacing: '-0.06em' }}>{Number(d)}</div>
            <div style={{ textAlign: 'center', padding: `0 ${18 * k}px ${30 * k}px`, fontFamily: font(BF), fontWeight: fw(BF, 700), fontSize: 34 * k, lineHeight: 1.35, color: th.alert, wordBreak: 'keep-all' }}>{end.b}</div>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>{v.slice(0, -1).slice(0, 3).map((x, i) => <div key={i} style={{ padding: `${20 * k}px 0` }}><Rule at={0.35 + i * 0.15} /><div style={{ marginTop: 18 * k, ...up(0.4 + i * 0.15) }}><div style={{ fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: 42 * k, color: acc }}>{x.a}</div><div style={st('items', 40 * sc.body, th.text, { lineHeight: 1.35 }, BF, 600)}>{x.b}</div></div></div>)}</div>
        </div><Src />
      </>;
    }
    case 'timeline.steps': return <>
      <Small /><div style={{ marginTop: 8 * k }}><Head max={84} /></div>
      <div style={{ marginTop: 42 * k, display: 'grid', gap: 14 * k, transform: elT(E.items, k) }}>{its.slice(0, 4).map((it, i) => {
        const v = splitLabel(it); const last = i === Math.min(4, its.length) - 1; const e = prog(t, 0.3 + i * 0.2, 0.5, 'expo');
        return <div key={i} style={{ display: 'grid', gridTemplateColumns: `${250 * k}px 1fr`, clipPath: `inset(0 ${(1 - e) * 100}% 0 0)` }}>
          <div style={{ background: last ? th.alert : s.tone === 'brand' ? '#fff' : p.theme.accent, color: !last && s.tone === 'brand' ? '#151A22' : '#fff', padding: `${30 * k}px ${24 * k}px`, fontFamily: font(NF), fontWeight: fw(NF, 800), fontSize: fitSize([v.a || `${i + 1}단계`], 200, 42, 28) * k, display: 'flex', alignItems: 'center' }}>{v.a || `${i + 1}단계`}</div>
          <div style={{ background: alpha(th.text, light ? 0.06 : 0.09), padding: `${30 * k}px ${30 * k}px`, ...st('items', 46 * sc.body, th.text, {}, BF, 700) }}>{v.b}</div></div>;
      })}</div><Src />
    </>;
    // ── 마무리 ──
    case 'cta.pin': {
      const e = prog(t, 0.4, 0.55, 'expo');
      return <>
        <Small /><div style={{ marginTop: 12 * k }}><Head max={108} /></div>
        {show('cta') && <div style={{ marginTop: 56 * k, background: '#fff', color: '#151A22', borderRadius: 22 * k, padding: `${34 * k}px ${38 * k}px`, opacity: e, transform: `${elT(E.cta, k) || ''} translateY(${(1 - e) * 50 * k}px)`, boxShadow: `0 ${20 * k}px ${50 * k}px rgba(0,0,0,.22)` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 * k, fontFamily: font(BF), fontWeight: fw(BF, 700), fontSize: 29 * k, color: '#5A6270', marginBottom: 14 * k }}><svg width={28 * k} height={28 * k} viewBox="0 0 24 24"><path d="M14 2l8 8-4 1-4 4-1 6-4-4-6 6 6-7-4-4 6-1 4-4z" fill={p.theme.alert || '#D6282E'} /></svg>고정 댓글</div>
          <div style={st('cta', 50 * sc.body, '#151A22', { lineHeight: 1.32, transform: undefined }, BF, 800)}>{s.cta || '자세한 신청 방법은 고정 댓글'}</div></div>}
        <Sub at={0.7} mt={34} /><Src />
      </>;
    }
  }
  return null;
}
