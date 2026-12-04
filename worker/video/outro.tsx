import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Outro, ShortProps } from './common';

/**
 * 엔딩 카드 — 영상 맨 끝: 오늘의 정책자금 로고(사이트 로고와 같은 모양) + 사이트 주소.
 * logoUrl 을 주면 그 이미지를 로고로 씀.
 */
const Mark: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 48 48">
    <defs><linearGradient id="og" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#20d3be" /><stop offset="1" stopColor="#0b7a70" /></linearGradient></defs>
    <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#og)" />
    <path d="M11 31h26" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M16 31a8 8 0 0 1 16 0" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M24 13v3.4M15 17l2.2 2.2M33 17l-2.2 2.2" stroke="#d9fff8" strokeWidth="2.8" strokeLinecap="round" />
  </svg>
);

export const OutroCard: React.FC<{ o: Outro; p: ShortProps; len: number; k: number; W: number; H: number }> = ({ o, p, len, k }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spring({ frame: f, fps, config: { damping: 16, stiffness: 110 } });
  const b = spring({ frame: f - 8, fps, config: { damping: 18 } });
  const fadeOut = interpolate(f, [len - 10, len], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const url = (o.url || 'todaypolicyfund.co.kr').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const font = "'Pretendard','Noto Sans KR',sans-serif";
  return (
    <AbsoluteFill style={{ background: o.bg ? o.bg : `radial-gradient(90% 60% at 50% 42%, ${p.theme.bg2} 0%, ${p.theme.bg} 70%)`, alignItems: 'center', justifyContent: 'center', opacity: fadeOut }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 * k, transform: `translateY(${interpolate(a, [0, 1], [40 * k, 0]) - 150 * k}px)`, opacity: a }}>
        {o.hideLogo ? null : o.logoUrl ? <Img src={o.logoUrl} style={{ height: 210 * k, objectFit: 'contain' }} /> : <Mark size={210 * k} />}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: font, fontWeight: 800, fontSize: 104 * k, color: o.nameColor || '#fff', letterSpacing: '-0.03em', lineHeight: 1.1, whiteSpace: 'pre-line' }}>{o.name || p.brand || '오늘의 정책자금'}</div>
          {!o.hideEn && <div style={{ fontFamily: font, fontWeight: 700, fontSize: 34 * k, color: o.enColor || '#7ff0e1', letterSpacing: '0.24em', marginTop: 16 * k }}>{o.en || 'TODAY POLICY FUND'}</div>}
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 520 * k, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 * k, opacity: b, transform: `translateY(${interpolate(b, [0, 1], [24 * k, 0])}px)` }}>
        <div style={{ fontFamily: font, fontWeight: 800, fontSize: 56 * k, color: o.urlColor || '#0E1726', background: o.urlBg || '#fff', padding: `${18 * k}px ${44 * k}px`, borderRadius: 999, borderLeft: `${10 * k}px solid ${o.urlBar || p.theme.alert || '#D6282E'}` }}>{url}</div>
        {!o.hideTagline && <div style={{ fontFamily: font, fontWeight: 600, fontSize: 36 * k, color: o.taglineColor || p.theme.sub, whiteSpace: 'pre-line', textAlign: 'center' }}>{o.tagline || '내 조건으로 가능한지 무료 확인'}</div>}
      </div>
    </AbsoluteFill>
  );
};
