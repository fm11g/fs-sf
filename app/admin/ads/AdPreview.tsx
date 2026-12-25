'use client';
import { useEffect, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { Ad } from '@/worker/video/Ad';
import { AD_FPS, AD_PARTS, adTimeline, partRect, SAFE, type AdPart, type AdPos, type AdSpec } from '@/worker/video/ad-core';

/** 렌더 워커와 같은 화면(worker/video/Ad.tsx)을 브라우저에서 재생. arrange 가 있으면 요소를 끌어서 옮김 */
export default function AdPreview({ spec, seek, arrange }: { spec: AdSpec; seek: { scene: number; n: number }; arrange?: { part: AdPart; setPart: (p: AdPart) => void; move: (p: AdPart, v: AdPos) => void; work: boolean } }) {
  const ref = useRef<PlayerRef>(null), box = useRef<HTMLDivElement>(null), drag = useRef<{ k: AdPart; x: number; y: number; at: AdPos } | null>(null);
  const [h, setH] = useState(640);
  const [snap, setSnap] = useState(false);
  const tl = adTimeline(spec), on = !!arrange;
  useEffect(() => { const f = () => setH(Math.max(380, Math.min(820, window.innerHeight - 200))); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  useEffect(() => { const s = tl.scenes[seek.scene]; if (s) { ref.current?.pause(); ref.current?.seekTo(s.from + Math.round(s.len * 0.8)); } }, [seek]);
  useEffect(() => { if (on) ref.current?.pause(); }, [on]);
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || !box.current || !arrange) return;
    const k = 1080 / box.current.getBoundingClientRect().width; let x = Math.round(d.at.x + (e.clientX - d.x) * k); const y = Math.round(d.at.y + (e.clientY - d.y) * k);
    const s = d.k !== 'ad' && Math.abs(x) < 16; if (s) x = 0; setSnap(s);
    arrange.move(d.k, { ...d.at, x, y });
  };
  const pc = (v: number, t: number) => `${(v / t) * 100}%`;
  const bar = (st: React.CSSProperties) => <div style={{ position: 'absolute', background: 'rgba(229,22,45,.28)', pointerEvents: 'none', ...st }} />;
  return (
    <div ref={box} style={{ width: (h * 9) / 16, maxWidth: '100%', margin: '0 auto', position: 'relative' }}>
      <Player className="rmt-player" ref={ref} component={Ad as any} inputProps={{ spec }} durationInFrames={tl.frames} compositionWidth={1080} compositionHeight={1920} fps={AD_FPS} controls={!on} clickToPlay={!on} acknowledgeRemotionLicense style={{ width: '100%', borderRadius: 12, overflow: 'hidden', background: '#000' }} />
      {arrange && (
        <div id="ad-arrange" style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 12, touchAction: 'none' }} onPointerMove={move} onPointerUp={() => { drag.current = null; setSnap(false); }} onPointerCancel={() => { drag.current = null; setSnap(false); }}>
          {bar({ left: 0, right: 0, top: 0, height: pc(SAFE.y, 1920) })}{bar({ left: 0, right: 0, bottom: 0, height: pc(1920 - SAFE.y - SAFE.h, 1920) })}
          {bar({ left: 0, width: pc(SAFE.x, 1080), top: pc(SAFE.y, 1920), height: pc(SAFE.h, 1920) })}{bar({ right: 0, width: pc(SAFE.x, 1080), top: pc(SAFE.y, 1920), height: pc(SAFE.h, 1920) })}
          {snap && <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#ffee1f' }} />}
          {AD_PARTS.map(([k, n]) => { const r = partRect(spec, k), a = arrange.part === k; return (
            <button key={k} data-part={k} type="button" aria-label={`${n} 옮기기`} aria-pressed={a} style={{ position: 'absolute', left: pc(r.x, 1080), top: pc(r.y, 1920), width: pc(r.w, 1080), height: pc(r.h, 1920), minHeight: 18, padding: 0, borderRadius: 4, background: a ? 'rgba(255,238,31,.12)' : 'transparent', border: `2px ${a ? 'solid #ffee1f' : 'dashed rgba(255,255,255,.75)'}`, cursor: arrange.work ? 'move' : 'default', touchAction: 'none', zIndex: a ? 2 : 1 }}
              onPointerDown={(e) => { arrange.setPart(k); if (!arrange.work) return; e.currentTarget.focus(); box.current?.querySelector('#ad-arrange')?.setPointerCapture?.(e.pointerId); drag.current = { k, x: e.clientX, y: e.clientY, at: { ...spec.layout[k] } }; }}
              onKeyDown={(e) => { const d: any = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d && arrange.work) { e.preventDefault(); const m = e.shiftKey ? 20 : 4, at = spec.layout[k]; arrange.move(k, { ...at, x: at.x + d[0] * m, y: at.y + d[1] * m }); } }}>
              <span style={{ position: 'absolute', left: 0, top: 0, fontSize: 11, lineHeight: '16px', padding: '0 5px', background: a ? '#ffee1f' : 'rgba(0,0,0,.6)', color: a ? '#111' : '#fff', borderRadius: '2px 0 4px 0', whiteSpace: 'nowrap' }}>{n}</span>
            </button>); })}
        </div>
      )}
    </div>
  );
}
