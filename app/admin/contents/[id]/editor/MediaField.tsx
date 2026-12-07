'use client';
import { useEffect, useState } from 'react';
import { listAssets, uploadAsset, type Asset } from '@/lib/assets-client';
import { AssetThumb } from '../Attachments';
import LibraryPicker from '../../../LibraryPicker';
import { Field, Num, Seg } from './controls';

/**
 * 장면 자료(영상·이미지)
 *  가져오기: 이 콘텐츠 첨부 · 보관함(다른 콘텐츠에서 만든 영상·이미지 · Gemini 생성 영상) · 새로 올리기 · ✨ Gemini 로 만들기
 *  보이는 방식: 원본 비율 그대로(흐린 배경으로 채움) / 꽉 채우기(잘림 · 기준 위치) · 자리: 채널 띠 아래 / 슬라이드 전체
 *  밝기 · 글자 뒤 어둡게 · 천천히 확대 · 영상 소리 크기
 */
export default function MediaField({ contentId, media, layout, set, canUpload, flow }: {
  contentId: string; media: any; layout: string; set: (m: any | undefined, layout?: string) => void; canUpload: boolean; flow?: React.ReactNode;
}) {
  const [list, setList] = useState<Asset[]>([]);
  const [tab, setTab] = useState<'' | 'here' | 'lib' | 'flow'>(media?.flow && !media?.url ? 'flow' : '');
  const [prog, setProg] = useState('');
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => { listAssets(contentId).then((x) => setList(Array.isArray(x) ? x : [])).catch(() => {}); }, [contentId]);
  const isVid = (u: string, k?: string) => (k ? k === 'video' : /\.(mp4|mov|webm|m4v)/i.test(u));
  const pick = (a: { url: string; kind: string; duration?: number | null }) => {
    set({ ...(media?.url ? { fit: media.fit, area: media.area, bright: media.bright, dim: media.dim, pos: media.pos } : { fit: layout === 'footage' ? 'contain' : 'cover' }), url: a.url, kind: a.kind, duration: a.duration || undefined, label: media?.label ?? '자료화면' });
    setTab('');
  };
  const cur = media?.url ? list.find((a) => a.url === media.url) : null;
  const video = media?.url && isVid(media.url, media.kind);
  const fit = media?.fit || 'cover';
  const bg = layout !== 'footage';
  const T = (k: typeof tab, label: string) => <button className={tab === k ? 'on' : ''} onClick={() => setTab(tab === k ? '' : k)}>{label}</button>;

  return (
    <div className="media-field">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
        <b style={{ fontSize: 13 }}>🎬 자료 (영상·이미지) {layout === 'footage' ? '— 화면 안 틀' : media?.url ? `— 배경${media.speak ? ' · AI 아나운서' : ''}` : ''}</b>
        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
          {!media?.url && layout !== 'footage' && list.some((a) => a.kind === 'video') && <button onClick={() => { const v = list.find((a) => a.kind === 'video')!; set({ url: v.url, kind: 'video', fit: 'contain', label: '자료화면' }, 'footage'); }}>자료화면 장면으로 바꾸기</button>}
          {T('here', media?.url ? '바꾸기' : '고르기')}
          {T('lib', '📚 보관함')}
          {flow && T('flow', '✨ Gemini로 만들기')}
          {media?.url && <button onClick={() => set(undefined)}>빼기</button>}
        </div>
      </div>

      {media?.url && (
        <div className="mf-cur">
          <div className={`mf-prev ${fit}`}>
            {video ? <video src={`${media.url}#t=${media.start || 0.5}`} onLoadedMetadata={(e) => setDim({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} muted playsInline preload="metadata" style={{ filter: `brightness(${media.bright ?? 1})`, objectFit: fit, objectPosition: media.pos || 'center' }} />
              : <img src={media.url} alt="" style={{ filter: `brightness(${media.bright ?? 1})`, objectFit: fit, objectPosition: media.pos || 'center' }} />}
            {bg && (media.dim ?? 0.7) > 0 && <div className="mf-dim" style={{ opacity: media.dim ?? 0.7 }} />}
          </div>
          <div style={{ display: 'grid', gap: 8, flex: 1, minWidth: 0 }}>
            <Field label="보이는 방식">
              <Seg value={fit} options={[['contain', '원본 그대로 (안 잘림)'], ['cover', '꽉 채우기 (잘림)']]} onChange={(v) => set({ ...media, fit: v })} />
            </Field>
            {bg && (
              <Field label="자리">
                <Seg value={media.area || 'below'} options={[['below', '채널 띠 아래'], ['full', '슬라이드 전체']]} onChange={(v) => set({ ...media, area: v === 'below' ? undefined : v })} />
              </Field>
            )}
            {fit === 'cover' && (
              <Field label="잘릴 때 기준">
                <Seg value={media.pos || 'center'} options={[['top', '위'], ['center', '가운데'], ['bottom', '아래']]} onChange={(v) => set({ ...media, pos: v === 'center' ? undefined : v })} />
              </Field>
            )}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
              <Range label="확대" v={Math.round((media.scale || 1) * 100)} min={100} max={300} unit="%" onChange={(x) => set({ ...media, scale: x === 100 ? undefined : x / 100 })} />
            </div>
            <div className="row" style={{ gap: 8, fontSize: 12 }}>
              <span className="mute">위치 {media.ox || media.oy ? `가로 ${media.ox || 0} · 세로 ${media.oy || 0}` : '가운데'} — 미리보기 아래 「화면에서 끌어서 이동 › 🎬 배경 영상」으로 마우스로 옮기기</span>
              {(media.ox || media.oy || media.scale) && <button onClick={() => { const m = { ...media }; delete m.ox; delete m.oy; delete m.scale; set(m); }}>위치 초기화</button>}
            </div>
            {dim && <span className="mute" style={{ fontSize: 11 }}>원본 {dim.w}×{dim.h}{dim.w > dim.h ? ' (가로 영상 — 꽉 채우면 양옆이 잘림 · 끌어서 보일 부분 고르기)' : ''}</span>}
            <Range label="영상 밝기" v={Math.round((media.bright ?? 1) * 100)} min={30} max={130} unit="%" onChange={(x) => set({ ...media, bright: x === 100 ? undefined : x / 100 })} />
            {bg && <Range label="글자 뒤 어둡게" v={Math.round((media.dim ?? 0.7) * 100)} min={0} max={100} unit="%" onChange={(x) => set({ ...media, dim: x / 100 })} hint="글자가 잘 안 보이면 올리세요" />}
            {video && <Range label={media.speak ? '아나운서 목소리' : '영상 소리'} v={Math.round((media.volume || 0) * 100)} min={0} max={100} unit="%" onChange={(x) => set({ ...media, volume: x ? x / 100 : undefined })} hint={media.speak ? '이 장면은 AI 목소리 대신 영상 소리를 씀' : '0 = 무음 · 대사(AI 목소리)와 함께 나오므로 10~30% 권장'} />}
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <label className="row" style={{ gap: 4, fontSize: 12 }}><input type="checkbox" checked={media.motion ?? fit !== 'contain'} onChange={(e) => set({ ...media, motion: e.target.checked })} /> 천천히 확대</label>
              {video && <Field label="시작(초)"><Num value={media.start || 0} step={0.5} min={0} max={Math.max(5, Math.floor(cur?.duration || media.duration || 60))} onChange={(v) => set({ ...media, start: v || undefined })} /></Field>}
              <Field label="라벨"><input value={media.label ?? ''} placeholder="자료화면" onChange={(e) => set({ ...media, label: e.target.value })} style={{ width: 100 }} /></Field>
            </div>
          </div>
        </div>
      )}

      {tab === 'here' && (
        <div className="media-pick">
          {canUpload && (
            <label className="media-up">
              <input type="file" hidden accept="image/*,video/mp4,video/quicktime,video/webm" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                try { const a = await uploadAsset(contentId, f, { note: '장면 자료' }, setProg); setList([a, ...list]); pick(a); } catch (er: any) { alert(er.message); }
                setProg(''); e.target.value = '';
              }} />
              <span>{prog || '＋ 새로 올리기'}</span>
            </label>
          )}
          {list.map((a) => (
            <button key={a.id} className={`media-opt ${media?.url === a.url ? 'on' : ''}`} onClick={() => pick(a)} title={`${a.name || ''}${a.note ? ` — ${a.note}` : ''}`}>
              <AssetThumb a={a} size={84} />
              <span>#{a.id} {a.kind === 'video' ? `🎬${a.duration ? ` ${a.duration}초` : ''}` : '🖼'}{/^Flow/.test(a.note || '') ? ' Flow' : ''}</span>
            </button>
          ))}
          {!list.length && !canUpload && <span className="mute">첨부 파일이 없습니다</span>}
        </div>
      )}
      {tab === 'lib' && <div style={{ marginTop: 8 }}><LibraryPicker types={['video', 'image']} current={media?.url} onPick={(x) => pick(x)} /></div>}
      {tab === 'flow' && flow}

      <style>{`
        .media-field{border:1px dashed var(--line,#dde3ee);border-radius:10px;padding:10px;margin:8px 0}
        .media-field button.on{background:var(--pri,#2b6cdf);color:#fff;border-color:var(--pri,#2b6cdf)}
        .media-pick{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
        .media-opt{display:grid;gap:2px;padding:4px;border:2px solid transparent;border-radius:8px;background:none;font-size:11px;cursor:pointer}
        .media-opt.on{border-color:var(--pri,#2b6cdf)}
        .media-up{display:grid;place-items:center;width:92px;height:104px;border:2px dashed var(--line,#dde3ee);border-radius:8px;font-size:12px;cursor:pointer;text-align:center}
        .mf-cur{display:flex;gap:12px;align-items:flex-start;margin-top:8px}
        .mf-prev{position:relative;width:90px;aspect-ratio:9/16;border-radius:8px;overflow:hidden;background:#000;flex:none}
        .mf-prev video,.mf-prev img{position:absolute;inset:0;width:100%;height:100%}
        .mf-dim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,17,32,.85),rgba(10,17,32,1))}
        .mf-range{display:grid;grid-template-columns:92px minmax(0,1fr) 46px;gap:8px;align-items:center;font-size:12px}
        .mf-range input{width:100%}
      `}</style>
    </div>
  );
}

function Range({ label, v, min, max, unit, onChange, hint }: { label: string; v: number; min: number; max: number; unit: string; onChange: (x: number) => void; hint?: string }) {
  return (
    <div>
      <div className="mf-range"><b>{label}</b><input type="range" min={min} max={max} step={5} value={v} onChange={(e) => onChange(Number(e.target.value))} /><span>{v}{unit}</span></div>
      {hint && <div className="mute" style={{ fontSize: 11, marginLeft: 100 }}>{hint}</div>}
    </div>
  );
}
