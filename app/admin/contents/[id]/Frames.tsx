'use client';
import { Thumbnail } from '@remotion/player';
import { fontHrefs } from '@/lib/fonts';
import { beatOf } from '@/lib/motion-guide';
import { FPS, Short, outroSec, sceneStarts, sizeOf, totalFrames, type ShortProps } from '@/worker/video/Short';

/**
 * 실제 영상 프레임 미리보기 — 렌더 워커와 같은 컴포지션(Short.tsx)의 장면별 한 장.
 * 디자인 단계 검토(장면별 최종 화면) · 스타일 고르기(첫 장면) 에서 씀. 브라우저에서 바로 그림 (렌더 필요 없음)
 */
export function frameOf(p: ShortProps, i: number) {
  const st = sceneStarts(p);
  const len = Math.max(1, Math.round(p.scenes[i].durationSec * FPS));
  return st[i] + Math.min(len - 2, Math.max(18, Math.round(len * 0.7)));
}

export function FrameThumb({ props, frame, width = 180 }: { props: ShortProps; frame: number; width?: number }) {
  const { w, h } = sizeOf(props);
  return (
    <Thumbnail className="rmt-player" component={Short as any} inputProps={props as any} compositionWidth={w} compositionHeight={h} durationInFrames={totalFrames(props)} fps={FPS}
      frameToDisplay={Math.max(0, Math.min(totalFrames(props) - 1, frame))} style={{ width, height: Math.round((width * h) / w), borderRadius: 8, overflow: 'hidden', display: 'block' }} />
  );
}

export default function Frames({ props, beats, notes, width = 180 }: { props: ShortProps; beats?: (string | undefined)[]; notes?: (string | undefined)[]; width?: number }) {
  const total = props.scenes.reduce((n, s) => n + s.durationSec, 0) + outroSec(props);
  const out = outroSec(props) > 0;
  return (
    <div className="frames">
      {fontHrefs().map((hf) => <link key={hf} rel="stylesheet" href={hf} />)}
      <div className="fr-h"><b>🎞 장면별 최종 화면</b><span className="mute">{props.scenes.length}장면{out ? ' + 엔딩' : ''} · 약 {total.toFixed(0)}초 · 실제 렌더와 같은 그림 (목소리 길이는 예상치)</span></div>
      <div className="fr-row">
        {props.scenes.map((s, i) => (
          <figure key={s.id} style={{ width }}>
            <figcaption><b>{i + 1}</b> {beatOf(beats?.[i])?.label || s.layout} <span className="mute">· {s.durationSec.toFixed(1)}초</span></figcaption>
            <FrameThumb props={props} frame={frameOf(props, i)} width={width} />
            {notes?.[i] && <p className="fr-n">🎙 {notes[i]}</p>}
          </figure>
        ))}
        {out && (
          <figure style={{ width }}>
            <figcaption><b>끝</b> 엔딩 카드 <span className="mute">· {outroSec(props).toFixed(1)}초</span></figcaption>
            <FrameThumb props={props} frame={totalFrames(props) - Math.round(outroSec(props) * FPS * 0.4)} width={width} />
          </figure>
        )}
      </div>
      <style>{`
        .frames .fr-h{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:8px}
        .frames .fr-h .mute{font-size:12px}
        .frames .fr-row{display:flex;gap:12px;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x proximity}
        .frames figure{margin:0;flex:none;scroll-snap-align:start}
        .frames figcaption{font-size:12px;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .frames .fr-n{font-size:12px;line-height:1.45;margin:5px 0 0;color:#334155}
      `}</style>
    </div>
  );
}
