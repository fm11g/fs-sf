'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { uploadAsset } from '@/lib/assets-client';
import { fontHrefs } from '@/lib/fonts';
import LibraryPicker from '../../LibraryPicker';
import { THUMB_SOURCE_KO, type ThumbChoice } from '@/worker/video/thumb-core';

/**
 * 작업대 › 08 렌더 · 09 업로드 › 🖼 업로드 썸네일
 *  ① 바탕 고르기: 렌더 정지 화면 / 영상에서 원하는 순간 / 직접 올린 이미지
 *  ② (선택) 제목 얹기 — 언론사 톤 썸네일 카드 (강조 단어 노란색)
 *  ③ [이 썸네일로 결정] → 유튜브(thumbnails.set) · 인스타 릴스(cover_url) 업로드 때 그대로 사용
 */
const W = 1080, H = 1920;
type Base = { src: string; source: 'still' | 'frame' | 'upload'; remote?: string; sec?: number };

function loadImg(src: string) {
  return new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('이미지를 불러오지 못했습니다')); i.src = src; });
}
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of [...para]) {
      if (ctx.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch;
    }
    out.push(line);
  }
  return out.slice(0, 3);
}

export default function ThumbBox({ c, mayWork, onDone }: { c: any; mayWork: boolean; onDone: () => void }) {
  const cur: ThumbChoice | undefined = c.design?.thumb;
  const stills: { url: string; alt?: string }[] = Array.isArray(c.images) ? c.images : [];
  const [open, setOpen] = useState(!cur);
  const [base, setBase] = useState<Base | null>(null);
  const [title, setTitle] = useState('');
  const [emph, setEmph] = useState('');
  const [pos, setPos] = useState<'top' | 'mid' | 'bottom'>('top');
  const [size, setSize] = useState(1);
  const [dark, setDark] = useState(0.35);
  const [brand, setBrand] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [lib, setLib] = useState(false);
  const [sec, setSec] = useState(1);
  const [dur, setDur] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null);
  const vid = useRef<HTMLVideoElement>(null);

  // 미리보기 다시 그리기
  useEffect(() => {
    const ctx = cv.current?.getContext('2d');
    if (!ctx || !base) return;
    let dead = false;
    (async () => {
      try {
        await document.fonts?.load?.('900 80px Pretendard').catch(() => {});
        const img = await loadImg(base.src);
        if (dead) return;
        // 9:16 꽉 채우기
        const r = Math.max(W / img.width, H / img.height);
        const iw = img.width * r, ih = img.height * r;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
        if (title.trim()) {
          const fs = Math.round(118 * size);
          ctx.font = `900 ${fs}px Pretendard, 'Noto Sans KR', sans-serif`;
          const lines = wrap(ctx, title.trim(), W - 140);
          const lh = fs * 1.18, block = lines.length * lh + 80;
          const y0 = pos === 'top' ? 230 : pos === 'mid' ? (H - block) / 2 : H - block - 260;
          // 글자 뒤 어둡게
          const g = ctx.createLinearGradient(0, y0 - 140, 0, y0 + block + 140);
          g.addColorStop(0, 'rgba(8,18,40,0)'); g.addColorStop(0.25, `rgba(8,18,40,${dark + 0.35})`); g.addColorStop(0.75, `rgba(8,18,40,${dark + 0.35})`); g.addColorStop(1, 'rgba(8,18,40,0)');
          ctx.fillStyle = g; ctx.fillRect(0, y0 - 140, W, block + 280);
          const words = emph.split(',').map((x) => x.trim()).filter(Boolean);
          ctx.textBaseline = 'top';
          lines.forEach((ln, i) => {
            const y = y0 + 40 + i * lh;
            const tw = ctx.measureText(ln).width;
            let x = (W - tw) / 2;
            // 강조 단어만 노란색으로
            const parts = words.length ? ln.split(new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`)) : [ln];
            for (const p of parts) {
              if (!p) continue;
              ctx.lineWidth = fs * 0.12; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineJoin = 'round';
              ctx.strokeText(p, x, y);
              ctx.fillStyle = words.includes(p) ? '#FFD400' : '#FFFFFF';
              ctx.fillText(p, x, y);
              x += ctx.measureText(p).width;
            }
          });
        }
        if (brand) {
          ctx.font = `800 44px Pretendard, sans-serif`;
          const t = '오늘의 정책자금', tw = ctx.measureText(t).width;
          ctx.fillStyle = '#0B5CFF'; ctx.beginPath(); (ctx as any).roundRect?.(60, 70, tw + 56, 80, 40); if (!(ctx as any).roundRect) ctx.rect(60, 70, tw + 56, 80); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(t, 88, 111);
        }
      } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    })();
    return () => { dead = true; };
  }, [base, title, emph, pos, size, dark, brand]);

  const grab = () => {
    const v = vid.current; if (!v) return;
    try {
      const k = document.createElement('canvas'); k.width = v.videoWidth; k.height = v.videoHeight;
      k.getContext('2d')!.drawImage(v, 0, 0);
      setBase({ src: k.toDataURL('image/jpeg', 0.92), source: 'frame', sec: Number(v.currentTime.toFixed(2)) });
      setMsg(null);
    } catch { setMsg({ ok: false, t: '이 영상 주소에서 화면을 가져올 수 없습니다 (스토리지 CORS) — 정지 화면이나 직접 올리기를 쓰세요' }); }
  };

  const decide = async () => {
    if (!base) return;
    setBusy('save'); setMsg(null);
    try {
      let url = base.remote || '';
      let source: ThumbChoice['source'] = base.source;
      // 정지 화면을 그대로 쓰면 다시 올릴 필요 없음 · 그 외(화면 캡처 · 제목 · 로고)는 그림을 만들어 올림
      if (!(base.remote && !title.trim() && !brand)) {
        const blob: Blob = await new Promise((ok, no) => cv.current!.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했습니다 (CORS)'))), 'image/jpeg', 0.9));
        const file = new File([blob], `thumb-${Date.now()}.jpg`, { type: 'image/jpeg' });
        const a = await uploadAsset(c.id, file, { note: `업로드 썸네일${title ? ` · ${title.slice(0, 40)}` : ''}` });
        url = a.url;
        if (title.trim()) source = 'cover';
      }
      await api(`/api/contents/${c.id}/thumb`, { action: 'set', url, source, frame_sec: base.sec, title: title || undefined, yt: cur?.yt !== false, ig: cur?.ig !== false });
      setMsg({ ok: true, t: c.youtube_id ? '저장했습니다 — 이미 올린 유튜브 영상엔 [유튜브에 다시 적용]을 누르세요' : '저장했습니다 — 업로드할 때 유튜브 · 인스타에 이 썸네일을 씁니다' });
      setOpen(false); setBase(null);
      onDone();
    } catch (e: any) { setMsg({ ok: false, t: /tainted|insecure|CORS/i.test(e.message) ? '이미지 보안(CORS) 때문에 그림을 만들 수 없습니다 — 직접 올리기를 쓰세요' : e.message }); }
    setBusy('');
  };
  const post = async (body: any, ok: string) => {
    setBusy(body.action); setMsg(null);
    try { await api(`/api/contents/${c.id}/thumb`, body); setMsg({ ok: true, t: ok }); onDone(); } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };

  return (
    <div className="card thumb-box">
      {fontHrefs().map((hf) => <link key={hf} rel="stylesheet" href={hf} />)}
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ margin: 0 }}>🖼 업로드 썸네일</h2>
          <p className="mute" style={{ margin: '4px 0 0' }}>유튜브 쇼츠(맞춤 썸네일) · 인스타 릴스(커버)에 업로드할 때 이 그림을 씁니다</p>
        </div>
        {mayWork && <button onClick={() => setOpen(!open)}>{open ? '닫기' : cur ? '바꾸기' : '고르기'}</button>}
      </div>

      <div className="row tb-cur" style={{ alignItems: 'flex-start', gap: 14, marginTop: 10 }}>
        {cur?.url ? <img src={cur.url} alt="" /> : stills[0] ? <img src={stills[0].url} alt="" style={{ opacity: 0.55 }} /> : <div className="tb-ph">렌더 후 선택</div>}
        <div style={{ flex: 1, display: 'grid', gap: 6, fontSize: 13 }}>
          {cur ? <b>결정됨 · {THUMB_SOURCE_KO[cur.source] || cur.source}{cur.title ? ` — “${cur.title}”` : ''}</b> : <b className="mute">아직 고르지 않음 → 유튜브는 자동 선택 · 인스타는 첫 장면 정지 화면</b>}
          {cur && mayWork && (
            <div className="row" style={{ gap: 12 }}>
              <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={cur.yt !== false} disabled={!!busy} onChange={(e) => post({ action: 'channels', yt: e.target.checked, ig: cur.ig !== false }, '저장했습니다')} /> 유튜브</label>
              <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={cur.ig !== false} disabled={!!busy} onChange={(e) => post({ action: 'channels', yt: cur.yt !== false, ig: e.target.checked }, '저장했습니다')} /> 인스타</label>
            </div>
          )}
          {cur && mayWork && (
            <div className="row" style={{ gap: 6 }}>
              {c.youtube_id && cur.yt !== false && <button disabled={!!busy} onClick={() => post({ action: 'apply_youtube' }, '유튜브 영상에 썸네일을 적용했습니다 (반영까지 몇 분 걸릴 수 있음)')}>{busy === 'apply_youtube' ? '적용 중…' : '유튜브에 다시 적용'}</button>}
              <button disabled={!!busy} onClick={() => confirm('썸네일 선택을 지우고 자동으로 둘까요?') && post({ action: 'clear' }, '자동으로 되돌렸습니다')}>자동으로</button>
            </div>
          )}
          {c.instagram_id && cur && <span className="mute">인스타는 게시 후 커버를 API 로 바꿀 수 없습니다 — 다음 게시부터 적용 (이미 올린 릴스는 앱에서 변경)</span>}
          <span className="mute">유튜브 맞춤 썸네일은 휴대전화 인증된 채널만 가능 · 쇼츠는 영상 처리 후 적용되어 업로드가 1~3분 더 걸립니다</span>
        </div>
      </div>

      {open && mayWork && (
        <div className="tb-edit">
          <div className="tb-left">
            <b>① 바탕</b>
            {stills.length > 0 && (
              <div className="tb-stills">
                {stills.map((s, i) => (
                  <button key={s.url} className={base?.remote === s.url ? 'on' : ''} onClick={() => { setBase({ src: s.url, remote: s.url, source: 'still' }); setMsg(null); }} title={s.alt}>
                    <img src={s.url} alt="" /><span>정지 {i + 1}</span>
                  </button>
                ))}
              </div>
            )}
            {c.video_url && (
              <div className="tb-frame">
                <video ref={vid} src={c.video_url} crossOrigin="anonymous" muted playsInline preload="auto" onLoadedMetadata={(e) => { setDur(e.currentTarget.duration || 0); e.currentTarget.currentTime = sec; }} />
                <input type="range" min={0} max={Math.max(1, dur - 0.1)} step={0.05} value={sec} onChange={(e) => { const t = Number(e.target.value); setSec(t); if (vid.current) vid.current.currentTime = t; }} />
                <div className="row" style={{ justifyContent: 'space-between' }}><span className="mute">{sec.toFixed(1)}초 / {dur.toFixed(1)}초</span><button onClick={grab}>이 화면으로</button></div>
              </div>
            )}
            <button onClick={() => setLib(!lib)} className={lib ? 'on' : ''} style={{ justifySelf: 'start' }}>📚 만든 썸네일 · 이미지 전부 불러오기</button>
            {lib && <LibraryPicker types={['thumb', 'image']} current={base?.remote} onPick={(x) => { setBase({ src: x.url, remote: x.url, source: 'upload' }); setBrand(false); setTitle(''); setLib(false); setMsg({ ok: true, t: `불러왔습니다 — ${x.topic || ''} (제목을 얹지 않으면 그대로 씁니다)` }); }} />}
            <label className="btn" style={{ display: 'inline-block' }}>
              <input type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setBase({ src: URL.createObjectURL(f), source: 'upload' }); setMsg(null); } e.target.value = ''; }} />
              직접 올리기 (9:16 권장)
            </label>

            <b style={{ marginTop: 10 }}>② 제목 얹기 (선택)</b>
            <textarea rows={2} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={'예: 제조업 시설자금\n최대 60억 (줄바꿈 가능 · 비우면 그림만)'} />
            <input value={emph} onChange={(e) => setEmph(e.target.value)} placeholder="노란색 강조 단어 (쉼표로 여러 개 · 예: 60억)" />
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['top', 'mid', 'bottom'] as const).map((p) => <button key={p} className={pos === p ? 'on' : ''} onClick={() => setPos(p)}>{p === 'top' ? '위' : p === 'mid' ? '가운데' : '아래'}</button>)}
              <label className="row" style={{ gap: 4 }}>크기 <input type="range" min={0.6} max={1.5} step={0.05} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
              <label className="row" style={{ gap: 4 }}>배경 어둡게 <input type="range" min={0} max={0.6} step={0.05} value={dark} onChange={(e) => setDark(Number(e.target.value))} /></label>
              <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={brand} onChange={(e) => setBrand(e.target.checked)} /> 채널 이름표</label>
            </div>
            {c.copy?.youtube?.title && <button className="link" onClick={() => setTitle(String(c.copy.youtube.title).replace(/#\S+/g, '').trim().slice(0, 30))}>↳ 유튜브 제목 가져오기</button>}
          </div>
          <div className="tb-right">
            <b>③ 미리보기</b>
            {base ? <canvas ref={cv} width={W} height={H} /> : <div className="tb-ph big">왼쪽에서 바탕을 고르세요</div>}
            <button className="pri" disabled={!base || !!busy} onClick={decide}>{busy === 'save' ? '저장 중…' : '이 썸네일로 결정'}</button>
          </div>
        </div>
      )}
      {msg && <p className={`msg ${msg.ok ? 'ok' : 'err'}`} style={{ fontSize: 13 }}>{msg.t}</p>}
      <style>{`
        .thumb-box .tb-cur img,.thumb-box .tb-ph{width:120px;aspect-ratio:9/16;object-fit:cover;border-radius:8px;background:#eef2f8;display:grid;place-items:center;font-size:12px;color:#7a869a}
        .thumb-box .tb-edit{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;margin-top:14px;border-top:1px solid var(--line,#e5e9f2);padding-top:14px}
        .thumb-box .tb-left{display:grid;gap:8px;align-content:start}
        .thumb-box .tb-left textarea,.thumb-box .tb-left input:not([type]){width:100%}
        .thumb-box .tb-stills{display:flex;gap:6px;flex-wrap:wrap}
        .thumb-box .tb-stills button{display:grid;gap:2px;padding:3px;border:2px solid transparent;border-radius:8px;background:none;font-size:11px;cursor:pointer}
        .thumb-box .tb-stills button.on{border-color:var(--pri,#2b6cdf)}
        .thumb-box .tb-stills img{width:64px;aspect-ratio:9/16;object-fit:cover;border-radius:5px}
        .thumb-box .tb-frame{display:grid;gap:4px;max-width:260px}
        .thumb-box .tb-frame video{width:140px;aspect-ratio:9/16;background:#000;border-radius:8px}
        .thumb-box .tb-right{display:grid;gap:8px;align-content:start;justify-items:start}
        .thumb-box .tb-right canvas,.thumb-box .tb-ph.big{width:min(240px,100%);aspect-ratio:9/16;height:auto;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.18)}
        .thumb-box button.on{background:var(--pri,#2b6cdf);color:#fff}
        .thumb-box button.link{background:none;border:0;color:var(--pri,#2b6cdf);padding:0;cursor:pointer;justify-self:start}
        @media (max-width:760px){.thumb-box .tb-edit{grid-template-columns:1fr}}
      `}</style>
    </div>
  );
}
