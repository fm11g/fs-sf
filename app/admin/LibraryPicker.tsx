'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export type LibItem = { id: number; content_id: string; kind: 'image' | 'video'; url: string; name?: string; note?: string; duration?: number | null; created_at: string; topic: string; slug: string; flow: boolean };

/**
 * 보관함 고르기 — 다른 콘텐츠에서 만든 영상 · 이미지 · 썸네일까지 전부 불러옴
 * types 를 여러 개 주면 탭으로 전환
 */
export default function LibraryPicker({ types, onPick, current }: { types: ('video' | 'image' | 'thumb')[]; onPick: (x: LibItem) => void; current?: string }) {
  const [type, setType] = useState(types[0]);
  const [flowOnly, setFlowOnly] = useState(false);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<LibItem[]>([]);
  const [more, setMore] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = async (append = false) => {
    setBusy(true); setErr('');
    try {
      const qs = new URLSearchParams({ type, ...(q ? { q } : {}), ...(flowOnly && type === 'video' ? { flow: '1' } : {}), ...(append && more ? { before: more } : {}) });
      const r = await api(`/api/library?${qs}`);
      setItems(append ? [...items, ...r.items] : r.items); setMore(r.more);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => { load(); }, [type, flowOnly]);
  const LABEL = { video: '🎬 영상', image: '🖼 이미지', thumb: '🖼 썸네일' } as const;
  return (
    <div className="lib-pick">
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {types.length > 1 && types.map((t) => <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{LABEL[t]}</button>)}
        {type === 'video' && <label className="row" style={{ gap: 4, fontSize: 12 }}><input type="checkbox" checked={flowOnly} onChange={(e) => setFlowOnly(e.target.checked)} /> Gemini(Flow)로 만든 것만</label>}
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="검색 (주제 · 이름 · 메모)" style={{ flex: 1, minWidth: 140 }} />
        <button onClick={() => load()} disabled={busy}>찾기</button>
      </div>
      {err && <p className="err" style={{ fontSize: 12 }}>{err}</p>}
      <div className="lib-grid">
        {items.map((x) => (
          <button key={`${x.id}-${x.url}`} className={`lib-it ${current === x.url ? 'on' : ''}`} onClick={() => onPick(x)} title={`${x.topic}\n${x.note || x.name || ''}`}>
            {x.kind === 'video'
              ? <video src={`${x.url}#t=0.5`} muted preload="metadata" playsInline onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => { e.currentTarget.pause(); }} />
              : <img src={x.url} alt="" loading="lazy" />}
            <span className="lib-tag">{x.flow ? 'Flow' : ''}{x.duration ? ` ${Number(x.duration).toFixed(0)}초` : ''}</span>
            <span className="lib-t">{x.topic || x.name || `#${x.id}`}</span>
            <span className="lib-d">{String(x.created_at).slice(5, 10).replace('-', '.')}</span>
          </button>
        ))}
        {!items.length && !busy && <p className="mute" style={{ fontSize: 12 }}>아직 없습니다</p>}
      </div>
      {more && <button onClick={() => load(true)} disabled={busy}>{busy ? '불러오는 중…' : '더 보기'}</button>}
      <style>{`
        .lib-pick{display:grid;gap:8px;border:1px solid var(--line,#e5e9f2);border-radius:10px;padding:8px;background:#fafbfe}
        .lib-pick button.on{background:var(--pri,#2b6cdf);color:#fff;border-color:var(--pri,#2b6cdf)}
        .lib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;max-height:340px;overflow:auto}
        .lib-it{position:relative;display:grid;gap:2px;padding:3px;border:2px solid transparent;border-radius:8px;background:#fff;cursor:pointer;text-align:left}
        .lib-it.on{border-color:var(--pri,#2b6cdf)}
        .lib-it video,.lib-it img{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:6px;background:#0b1220;display:block}
        .lib-tag{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.6);color:#fff;font-size:10px;padding:1px 5px;border-radius:4px}
        .lib-tag:empty{display:none}
        .lib-t{font-size:11px;line-height:1.3;max-height:2.6em;overflow:hidden}
        .lib-d{font-size:10px;color:#8a94a6}
      `}</style>
    </div>
  );
}
