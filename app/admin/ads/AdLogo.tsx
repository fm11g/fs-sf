'use client';
import { useState } from 'react';
import MediaPicker, { uploadMedia } from './MediaPicker';
import type { AdSpec } from '@/worker/video/ad-core';

/** 회사 로고 — 이미지를 바로 올리거나 보관함에서 골라 넣음 */
export default function AdLogo({ spec, edit, work }: { spec: AdSpec; edit: (f: (s: AdSpec) => void) => void; work: boolean }) {
  const g = spec.logo, [lib, setLib] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const put = (url: string) => { edit((s) => { s.logo.url = url; if (s.logo.mode === 'text') s.logo.mode = 'image'; }); setLib(false); };
  const upload = async (f?: File) => {
    if (!f) return;
    setMsg('');
    if (!/\.(png|jpe?g|webp|svg)$/i.test(f.name)) return setMsg('⚠ PNG · JPG · WEBP · SVG 이미지만 됩니다');
    if (f.size > 10 * 1048576) return setMsg('⚠ 로고는 10MB 이하로 올려 주세요');
    setBusy(true);
    try { put((await uploadMedia(f)).url); setMsg('로고를 넣었습니다. 보관함에도 저장돼 다른 광고에서 다시 고를 수 있습니다.'); } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy(false);
  };
  return (
    <div className="ad-form" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (work && !busy) upload(e.dataTransfer.files[0]); }}>
      <h2>회사 로고</h2>
      <div className="row">
        {g.url && <img src={g.url} alt="지금 로고" style={{ height: 56, maxWidth: 180, objectFit: 'contain', padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: g.plate ? '#fff' : spec.bg.c1 }} />}
        <label className="ad-file" style={{ position: 'relative', overflow: 'hidden', cursor: 'pointer', opacity: work && !busy ? 1 : 0.5 }}>{busy ? '올리는 중…' : g.url ? '다른 로고 올리기' : '로고 이미지 올리기'}<input id="logo-file" type="file" disabled={!work || busy} accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        <button type="button" onClick={() => setLib(!lib)}>{lib ? '보관함 닫기' : '보관함에서 고르기'}</button>
        {g.url && <button type="button" onClick={() => edit((s) => { s.logo.url = ''; s.logo.mode = 'text'; })}>로고 빼기</button>}
      </div>
      {!g.url && <p className="mute" style={{ margin: 0 }}>배경이 투명한 PNG 가 가장 깔끔합니다. 파일을 여기로 끌어 놓아도 됩니다.</p>}
      {msg && <p className={msg.startsWith('⚠') ? 'over' : 'mute'} role="status" style={{ margin: 0 }}>{msg}</p>}
      {lib && <MediaPicker kinds={['image']} mayWork={work} current={g.url} onPick={(x) => put(x.url)} />}
      {g.url && <div className="row">{([['image', '로고만'], ['both', '로고와 회사명'], ['text', '회사명만']] as const).map(([k, l]) => <button key={k} type="button" className={g.mode === k ? 'pri' : ''} aria-pressed={g.mode === k} onClick={() => edit((s) => { s.logo.mode = k; })}>{l}</button>)}</div>}
      {g.url && g.mode !== 'text' && <label className="row"><input type="checkbox" checked={!!g.plate} onChange={(e) => edit((s) => { s.logo.plate = e.target.checked; })} /> 로고 뒤에 흰 바탕 깔기 (어두운 로고가 안 보일 때)</label>}
      {(g.mode !== 'image' || !g.url) && <label className="af"><span>회사명</span><input value={g.t} onChange={(e) => edit((s) => { s.logo.t = e.target.value; })} /></label>}
      {(g.mode === 'text' || !g.url) && <label className="row"><input type="checkbox" checked={g.mark} onChange={(e) => edit((s) => { s.logo.mark = e.target.checked; })} /> 앞에 그래프 아이콘 붙이기</label>}
      <label className="af"><span>크기 {g.s}</span><input type="range" min={30} max={150} value={g.s} onChange={(e) => edit((s) => { s.logo.s = Number(e.target.value); })} /></label>
      <p className="mute" style={{ margin: 0 }}>위치는 [글자 · 위치] 탭에서 로고를 끌어 옮기세요.</p>
    </div>
  );
}
