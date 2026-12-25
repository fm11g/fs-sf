import React from 'react';
import { AbsoluteFill, Audio, Img, Loop, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from 'remotion';
import { alpha, clamp01, font, fw } from './common';
import { AD_FPS, AD_TYPES, adTimeline, baseRect, capsOf, fit, logoH, type AdMedia, type AdPart, type AdProps, type AdRole, type AdScene, type AdSpec } from './ad-core';

/** 광고 틀 컴포지션 (1080×1920) — 워커 렌더와 관리자 [광고 제작] 미리보기가 같은 파일을 씀 */
export const adMeta: CalculateMetadataFunction<AdProps> = ({ props }) => ({ durationInFrames: adTimeline(props.spec).frames, width: 1080, height: 1920, fps: AD_FPS });

const ez = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const PY = 648, PH = 628, DARK = '#0b1430';

/** 글자 간격 (1/100 em) — 전체 공통 */
const LS = React.createContext(-3);
/** 종류별 폰트: 따로 고르지 않았으면 제목 · 본문 기본 폰트 */
const ff = (p: AdSpec, r: AdRole) => p.type[r].f || (r === 'title' || r === 'logo' ? p.font.title : p.font.body);
/** 요소 묶음 — 기본 자리의 가운데를 기준으로 이동 · 배율 */
const Part: React.FC<{ p: AdSpec; k: AdPart; children: React.ReactNode }> = ({ p, k, children }) => {
  const l = p.layout[k], b = baseRect(p, k);
  return <AbsoluteFill style={{ transform: `translate(${l.x}px, ${l.y}px) scale(${l.s})`, transformOrigin: `${b.x + b.w / 2}px ${b.y + b.h / 2}px` }}>{children}</AbsoluteFill>;
};

/** 한 줄 글자 — 가운데(또는 왼쪽) 정렬, 칸을 넘으면 자동 축소 */
const T: React.FC<{ t?: string; x: number; y: number; s: number; w?: number; c: string; f: string; max?: number; left?: boolean; style?: React.CSSProperties }> = ({ t, x, y, s, w = 700, c, f, max = 1000, left, style }) => {
  const ls = React.useContext(LS);
  if (!t) return null;
  const size = fit(t, s, max / (1 + Math.max(0, ls + 3) / 93));
  return <div style={{ position: 'absolute', left: left ? x : x - 600, width: left ? undefined : 1200, top: y - size, height: size * 2, lineHeight: `${size * 2}px`, textAlign: left ? 'left' : 'center', whiteSpace: 'pre', fontFamily: font(f), fontWeight: fw(f, w), fontSize: size, letterSpacing: `${ls / 100}em`, color: c, ...style }}>{t}</div>;
};

const Fill: React.FC<{ m: AdMedia; zoom?: number; dx?: number }> = ({ m, zoom = 1, dx = 0 }) => {
  const pos = `${m.x ?? 50}% ${m.y ?? 50}%`, contain = m.fit === 'contain';
  // 보이는 부분(objectPosition)과 확대 기준점을 같게 → 어디로 옮겨도 빈틈이 생기지 않음
  const st: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: contain ? 'contain' : 'cover', objectPosition: pos, transformOrigin: pos, transform: `scale(${m.z || 1})`, maxWidth: 'none', borderRadius: 0 };
  if (m.kind === 'video') {
    const v = <OffthreadVideo src={m.url} muted style={st} />;
    const d = Math.floor((Number(m.duration) || 0) * AD_FPS);
    return d > 5 ? <Loop durationInFrames={d}>{v}</Loop> : v;
  }
  return <AbsoluteFill style={contain ? undefined : { transform: `scale(${zoom}) translateX(${dx}px)` }}><Img src={m.url} style={st} /></AbsoluteFill>;
};

const Bg: React.FC<{ p: AdSpec }> = ({ p }) => {
  const t = useCurrentFrame() / AD_FPS, b = p.bg;
  if (b.type === 'media' && b.media?.url) return <AbsoluteFill style={{ background: b.c2 }}><Fill m={b.media} /><AbsoluteFill style={{ background: `rgba(0,0,0,${b.dim / 100})` }} /></AbsoluteFill>;
  const dx = Math.sin(t / 6) * 16;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(900px 900px at 160px 80px, ${alpha(b.c3, 0.95)}, ${alpha(b.c3, 0)}), radial-gradient(900px 900px at 1030px 1500px, ${alpha(b.c3, 0.55)}, ${alpha(b.c3, 0)}), linear-gradient(${b.c1}, ${b.c2})` }}>
      <svg width={1080} height={1920} style={{ position: 'absolute', transform: b.pat === 'wave' ? `translateX(${dx}px)` : undefined }} fill="none" stroke={p.line} strokeWidth={2}>
        {b.pat === 'wave' && Array.from({ length: 9 }, (_, i) => <path key={i} opacity={0.09 + i * 0.02} d={`M-40 ${70 + i * 26} C300 ${-60 + i * 40} 700 ${230 + i * 14} 1120 ${30 + i * 30} M-40 ${1800 - i * 24} C360 ${1650 + i * 20} 700 ${1900 - i * 26} 1120 ${1700 - i * 18}`} />)}
        {b.pat === 'dots' && <><defs><pattern id="ad-dots" width={48} height={48} patternUnits="userSpaceOnUse"><circle cx={20} cy={20} r={3.5} fill={p.line} stroke="none" /></pattern></defs><rect width={1080} height={1920} fill="url(#ad-dots)" stroke="none" opacity={0.26} /></>}
        {b.pat === 'grid' && <g opacity={0.16}>{Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${i * 90} 0V1920`} />)}{Array.from({ length: 23 }, (_, i) => <path key={`h${i}`} d={`M0 ${i * 90 - 90 + ((t * 8) % 90)}H1080`} />)}</g>}
      </svg>
    </AbsoluteFill>
  );
};

/** 가운데 화면 (사진 · 영상 · 막대 · 카드 · 일정 · 큰 글자) */
const Panel: React.FC<{ s: AdScene; p: AdSpec; len: number; i: number }> = ({ s, p, len, i }) => {
  const f = useCurrentFrame(), t = f / AD_FPS, F = ff(p, 'panel'), K = p.type.panel.s, c1 = p.badge.c1, c2 = p.badge.c2, ac = p.tag.c, R = s.rows || [];
  const n = Math.max(1, R.length);
  if (s.type === 'media') return (
    <AbsoluteFill style={{ background: '#20242c' }}>
      {s.media?.url ? <Fill m={s.media} zoom={1.05 + (f / len) * 0.05} dx={(i % 2 ? -1 : 1) * ((f / len) * 18 - 9)} /> : <T t="사진이나 영상을 골라 주세요" x={540} y={PH / 2} s={42} c="#fff" f={F} />}
    </AbsoluteFill>
  );
  const card = (k: number, at: number): React.CSSProperties => { const e = ez((t - at) / 0.35); return { opacity: e, transform: `translateY(${(1 - e) * 50}px)`, position: 'absolute', background: '#fff', borderRadius: 14, boxShadow: '0 10px 26px rgba(11,42,90,.25)', overflow: 'hidden' }; };
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${s.c1}, ${s.c2})` }}>
      <T t={s.head} x={540} y={128} s={(43) * K} w={800} c={DARK} f={F} max={960} />
      {s.type === 'bars' && (() => {
        const mx = Math.max(...R.map((r) => Number(r.n) || 0), 0.001), h = Math.min(114, 270 / n - 20);
        return <>
          {R.map((r, k) => {
            const L = k === R.length - 1, y = 206 + k * (h + 26), e = ez((t - 0.25 - k * 1.4) / 0.8), w = (750 * (Number(r.n) || 0)) / mx;
            return <React.Fragment key={k}>
              <T left t={r.a} x={44} y={y + h / 2} s={(42) * K} w={L ? 900 : 700} c={L ? c1 : '#55627c'} f={F} max={160} />
              <div style={{ position: 'absolute', left: 215, top: y, height: h, width: w * e, background: L ? `linear-gradient(90deg, ${c1}, ${c2})` : '#aab6ca' }} />
              <T left t={r.b} x={242} y={y + h / 2} s={(L ? 62 : 44) * K} w={L ? 900 : 800} c={L ? '#fff' : DARK} f={F} max={Math.max(150, w - 50)} style={{ opacity: clamp01((e - 0.7) * 4) }} />
            </React.Fragment>;
          })}
          {s.stamp && (() => { const u = ez((t - 0.25 - n * 1.4 - 1.6) / 0.3); return <div style={{ position: 'absolute', right: 34, top: 474, opacity: u, transform: `rotate(-3deg) scale(${1.5 - 0.5 * u})`, background: '#ffee1f', border: `6px solid ${ac}`, color: ac, padding: '6px 26px', fontFamily: font(F), fontWeight: 900, fontSize: fit(s.stamp, 56 * K, 400), letterSpacing: `${p.ls / 100}em`, whiteSpace: 'nowrap', lineHeight: 1.25 }}>{s.stamp}</div>; })()}
        </>;
      })()}
      {s.type === 'cards' && R.map((r, k) => { const w = (992 - (n - 1) * 28) / n; return (
        <div key={k} style={{ ...card(k, 0.05 + k * 0.78), left: 44 + k * (w + 28), top: s.head ? 180 : 134, width: w, height: 300 }}>
          <div style={{ position: 'absolute', left: w / 2 - 38, top: 34, width: 76, height: 76, borderRadius: 38, background: [c2, ac, '#12a06a'][k] }} />
          <T t={String(k + 1)} x={w / 2} y={72} s={(42) * K} w={900} c="#fff" f={F} />
          <T t={r.a} x={w / 2} y={162} s={(47) * K} w={800} c={DARK} f={F} max={w - 28} /><T t={r.b} x={w / 2} y={232} s={(50) * K} w={900} c={c1} f={F} max={w - 28} />
        </div>); })}
      {s.type === 'dates' && R.map((r, k) => { const w = (968 - (n - 1) * 32) / n; return (
        <div key={k} style={{ ...card(k, 0.1 + k * 2), left: 56 + k * (w + 32), top: 182, width: w, height: s.low ? 290 : 356 }}>
          <div style={{ height: 86, background: c1 }} /><T t={r.a} x={w / 2} y={44} s={(48) * K} w={800} c="#fff" f={F} max={w - 30} />
          <T t={r.b} x={w / 2} y={126} s={(40) * K} c={DARK} f={F} max={w - 30} /><T t={r.c} x={w / 2} y={214} s={(108) * K} w={900} c={ac} f={F} max={w - 50} />
          {!s.low && <T t={r.d} x={w / 2} y={308} s={(36) * K} w={600} c="#55627c" f={F} max={w - 30} />}
        </div>); })}
      {s.type === 'text' && String(s.body || '').split('\n').slice(0, 4).map((l, k, a) => <T key={k} t={l} x={540} y={(s.head ? 340 : 290) + (k - (a.length - 1) / 2) * 96} s={(74) * K} w={900} c={k % 2 ? ac : c1} f={F} max={960} style={{ opacity: ez((t - 0.1 - k * 0.5) / 0.4) }} />)}
      {!s.low && <T t={s.src} x={540} y={PH - 28} s={(25) * K} w={500} c="#33425f" f={F} max={1020} />}
    </AbsoluteFill>
  );
};

const Low: React.FC<{ s: AdScene; p: AdSpec; first: boolean }> = ({ s, p, first }) => {
  const e = first ? 1 : ez(useCurrentFrame() / AD_FPS / 0.4);
  if (!s.low) return null;
  const B = p.badge.t.split('/').map((x) => x.trim()).filter(Boolean);
  return (
    <div style={{ position: 'absolute', left: 44, top: PH - 134, width: 992, height: 96, clipPath: `inset(-30px ${(1 - e) * 100}% -40px -30px)`, background: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,.27)' }}>
      <div style={{ position: 'absolute', width: 138, height: 96, background: `linear-gradient(145deg, ${p.badge.c1}, ${p.badge.c2})` }} />
      {B.map((l, j) => <T key={j} t={l} x={69} y={48 + (j - (B.length - 1) / 2) * 33} s={B.length > 1 ? 28 : 34} w={800} c="#fff" f={ff(p, 'low')} max={122} />)}
      <T t={s.low} x={565} y={48} s={p.type.low.s} w={p.type.low.w} c={DARK} f={ff(p, 'low')} max={810} />
    </div>
  );
};

const Caption: React.FC<{ s: AdScene; p: AdSpec }> = ({ s, p }) => {
  const t = useCurrentFrame() / AD_FPS;
  const c = capsOf(s).filter((x) => t >= x.t).pop();
  return <>{c?.lines.map((l, j) => <T key={j} t={l} x={540} y={1368 + (j - (c.lines.length - 1) / 2) * p.cap.s * 1.35} s={p.cap.s} w={p.type.cap.w} c={p.ink} f={ff(p, 'cap')} />)}</>;
};

export const Ad: React.FC<AdProps> = ({ spec: p }) => {
  const { durationInFrames } = useVideoConfig(), frame = useCurrentFrame();
  const { scenes } = adTimeline(p);
  const lines = p.title.filter((l) => l.t), H = lines.reduce((a, l) => a + l.s * 1.17, 0);
  let ty = 212 + (410 - H) / 2;
  const pic = p.logo.mode !== 'text' && !!p.logo.url, lh = logoH(p), mk = p.logo.s * 1.15, F = p.font.body;
  return (
    <LS.Provider value={p.ls}><AbsoluteFill style={{ background: p.bg.c2, overflow: 'hidden' }}>
      <Bg p={p} />
      <Part p={p} k="ad">{p.ad.on && <div style={{ position: 'absolute', left: 60, top: 146, border: `2px solid ${alpha(p.ink, 0.75)}`, borderRadius: 8, padding: '0 17px', height: 52, lineHeight: '48px', fontFamily: font(F), fontWeight: fw(F, 700), fontSize: 32, color: p.ink, whiteSpace: 'nowrap' }}>{p.ad.t}</div>}</Part>
      <Part p={p} k="title">{lines.map((l, i) => { const h = l.s * 1.17, y = ty + h / 2; ty += h; return <T key={i} t={l.t} x={540} y={y} s={l.s} w={p.type.title.w} c={l.c} f={ff(p, 'title')} />; })}</Part>
      <Part p={p} k="panel"><div style={{ position: 'absolute', left: 0, top: PY - 6, width: 1080, height: PH + 12, background: p.line }} />
      <div style={{ position: 'absolute', left: 0, top: PY, width: 1080, height: PH, overflow: 'hidden', background: '#20242c' }}>
        {scenes.map(({ s, from, len }, i) => (
          // 마지막 장면은 끝까지 유지
          <Sequence key={s.id} from={from} durationInFrames={i === scenes.length - 1 ? durationInFrames - from : len} name={`${i + 1} ${AD_TYPES.find((x) => x[0] === s.type)?.[1]}`}>
            <AbsoluteFill><Panel s={s} p={p} len={len} i={i} /><Low s={s} p={p} first={i === 0} />
              {p.aiLabel && s.type === 'media' && s.media?.ai && <div style={{ position: 'absolute', right: 18, top: 30, background: 'rgba(0,0,0,.55)', color: '#fff', borderRadius: 6, padding: '0 14px', height: 42, lineHeight: '42px', fontFamily: font(F), fontWeight: fw(F, 600), fontSize: 24 }}>AI로 만든 영상</div>}</AbsoluteFill>
          </Sequence>
        ))}
        {p.tag.on && p.tag.t && <div style={{ position: 'absolute', left: 0, top: 26, height: 56, lineHeight: '56px', padding: '0 60px 0 34px', background: `linear-gradient(90deg, ${p.tag.c} 72%, ${alpha(p.tag.c, 0)})`, color: '#fff', fontFamily: font(F), fontWeight: fw(F, 700), fontSize: 33, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>{p.tag.t}</div>}
      </div></Part>
      {scenes.map(({ s, from, len }, i) => (
        <Sequence key={s.id} from={from} durationInFrames={i === scenes.length - 1 ? durationInFrames - from : len}>
          {p.cap.on && <Part p={p} k="cap"><Caption s={s} p={p} /></Part>}
          {s.audio?.url && <Audio src={s.audio.url} />}
        </Sequence>
      ))}
      <Part p={p} k="logo"><div style={{ position: 'absolute', left: 0, top: 1420, width: 1080, height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20 }}>
        {pic && <div style={{ flex: 'none', height: lh, maxWidth: p.logo.mode === 'both' ? 420 : 900, boxSizing: 'border-box', display: 'flex', ...(p.logo.plate ? { background: '#fff', borderRadius: 16, padding: `${lh * 0.12}px ${lh * 0.2}px` } : {}) }}><Img src={p.logo.url!} style={{ height: '100%', maxWidth: '100%', objectFit: 'contain' }} /></div>}
        {(!pic || p.logo.mode === 'both') && <>
          {!pic && p.logo.mark && <svg width={mk} height={mk} viewBox="0 0 76 76" style={{ flex: 'none' }}><rect width={76} height={76} rx={18} fill={p.badge.c2} /><path d="M18.5 56V42M32.5 56V34M46.5 56V26" stroke="#fff" strokeWidth={9} /><circle cx={59} cy={18} r={7} fill="#ffee1f" /></svg>}
          <span style={{ fontFamily: font(ff(p, 'logo')), fontWeight: fw(ff(p, 'logo'), p.type.logo.w), fontSize: fit(p.logo.t, p.logo.s, pic ? 540 : 940 - (p.logo.mark ? mk + 20 : 0)), color: p.ink, letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>{p.logo.t}</span>
        </>}
      </div></Part>
      <Part p={p} k="notes">{p.notes.split('\n').slice(0, 4).map((l, j) => <T key={j} t={l} x={540} y={1600 + j * p.type.notes.s * 1.48} s={p.type.notes.s} w={p.type.notes.w} c={p.ink} f={ff(p, 'notes')} max={1020} style={{ opacity: 0.82 }} />)}</Part>
      {p.bgm.url && <Audio loop src={p.bgm.url} volume={(p.bgm.v / 100) * clamp01((durationInFrames - frame) / 30)} />}
    </AbsoluteFill></LS.Provider>
  );
};
