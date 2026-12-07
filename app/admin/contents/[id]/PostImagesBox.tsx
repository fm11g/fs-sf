'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/**
 * 작업대 › 07 정보글 › 🖼 문단 이미지
 * 소제목 문단마다 AI 이미지를 만들어 본문 중간중간에 넣음 — 개수만 정하면 고르게 퍼뜨려 자동 배치
 */
export default function PostImagesBox({ contentId, mayWork }: { contentId: string; mayWork: boolean }) {
  const [d, setD] = useState<any>(null);
  const [n, setN] = useState(3);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = () => api(`/api/contents/${contentId}/post-images`).then((x) => { setD(x); setN(x.count); }).catch((e) => setMsg({ ok: false, t: e.message }));
  useEffect(() => { load(); }, [contentId]);
  const run = async (body: any, label: string) => {
    setBusy(label); setMsg(null);
    try {
      const r = await api(`/api/contents/${contentId}/post-images`, body);
      setD(r); setN(r.count);
      setMsg(r.errors?.length ? { ok: false, t: `${r.made ?? 0}장 만듦 · 실패: ${r.errors.slice(0, 2).join(' / ')}` } : { ok: true, t: r.made != null ? `${r.made}장 새로 만들었습니다 — 발행 · 미리보기에 바로 반영 (이미 발행한 글은 [다시 발행])` : '저장했습니다' });
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };
  if (!d) return null;
  const stills = d.mode === 'stills';
  const imgOf = (sec: string) => d.images.find((x: any) => x.section === sec);

  return (
    <div className="card pimg">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ margin: 0 }}>🖼 문단 이미지</h2>
          <p className="mute" style={{ margin: '4px 0 0' }}>
            {stills ? '설정이 「렌더 정지 화면」 모드입니다 — [설정 › 정보글 대표 이미지]에서 「문단 이미지(AI)」로 바꾸면 문단마다 그림을 만듭니다'
              : '소제목 문단마다 AI 이미지를 만들어 본문 중간중간에 넣습니다 (FAQ · 마무리 문단은 건너뜀). 개수만 정하면 고르게 배치됩니다'}
          </p>
        </div>
      </div>
      {!stills && (
        <>
          <div className="row" style={{ gap: 8, margin: '10px 0', flexWrap: 'wrap' }}>
            <b style={{ fontSize: 13 }}>넣을 개수</b>
            <button disabled={!mayWork || n <= 0 || !!busy} onClick={() => setN(Math.max(0, n - 1))}>－</button>
            <b style={{ minWidth: 28, textAlign: 'center', fontSize: 18 }}>{n}</b>
            <button disabled={!mayWork || n >= Math.min(8, d.sections.length) || !!busy} onClick={() => setN(Math.min(8, n + 1))}>＋</button>
            <span className="mute">/ 소제목 {d.sections.length}개 · 기본 {d.default}장</span>
            {mayWork && <button className="pri" disabled={!!busy} onClick={() => run({ action: 'make', count: n }, 'make')}>{busy === 'make' ? '만드는 중… (장당 10~30초)' : n === d.images.length && n === d.count ? '빠진 것 채우기' : `${n}장으로 맞추기`}</button>}
            {mayWork && d.images.length > 0 && <button disabled={!!busy} onClick={() => confirm('문단 이미지를 전부 새로 만들까요?') && run({ action: 'make', count: n, force: true }, 'force')}>{busy === 'force' ? '다시 만드는 중…' : '전부 다시'}</button>}
          </div>
          <div className="pimg-list">
            {d.targets.map((sec: string, i: number) => {
              const im = imgOf(sec);
              return (
                <div key={sec} className="pimg-item">
                  {im ? <a href={im.url} target="_blank" rel="noreferrer"><img src={im.url} alt={im.alt} /></a> : <div className="pimg-ph">{busy ? '…' : '아직 없음'}</div>}
                  <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                    <b style={{ fontSize: 13 }}>{i + 1}. ## {sec}</b>
                    {im && <input defaultValue={im.alt} disabled={!mayWork} onBlur={(e) => e.target.value !== im.alt && run({ action: 'alt', section: sec, alt: e.target.value }, 'alt')} title="대체텍스트 (SEO)" />}
                    {im?.prompt && <span className="mute" style={{ fontSize: 11 }} title={im.prompt}>{im.prompt.slice(0, 110)}{im.prompt.length > 110 ? '…' : ''}</span>}
                    {mayWork && im && (
                      <div className="row" style={{ gap: 4 }}>
                        <button disabled={!!busy} onClick={() => run({ action: 'redo', section: sec }, `redo:${sec}`)}>{busy === `redo:${sec}` ? '다시 만드는 중…' : '이 그림만 다시'}</button>
                        <button disabled={!!busy} onClick={() => run({ action: 'remove', section: sec }, `rm:${sec}`)}>빼기</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {!d.targets.length && <p className="mute">{d.count === 0 ? '개수 0 — 문단 이미지 없이 렌더 정지 화면을 씁니다' : '본문에 소제목(##)이 없습니다'}</p>}
          </div>
        </>
      )}
      {msg && <p className={`msg ${msg.ok ? 'ok' : 'err'}`} style={{ fontSize: 13 }}>{msg.t}</p>}
      <style>{`
        .pimg .pimg-list{display:grid;gap:10px}
        .pimg .pimg-item{display:grid;grid-template-columns:150px minmax(0,1fr);gap:12px;align-items:start;border-top:1px solid var(--line,#eef1f6);padding-top:10px}
        .pimg .pimg-item img,.pimg .pimg-ph{width:150px;aspect-ratio:3/2;object-fit:cover;border-radius:8px;background:#eef2f8;display:grid;place-items:center;font-size:12px;color:#7a869a}
        .pimg .pimg-item input{width:100%;font-size:12px}
      `}</style>
    </div>
  );
}
