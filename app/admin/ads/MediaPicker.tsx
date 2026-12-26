'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { probe } from '@/lib/assets-client';
import { sbBrowser } from '@/lib/supabase/client';

export type MediaItem = { id: number | string; kind: 'video' | 'image' | 'audio'; url: string; name?: string | null; note?: string | null; duration?: number | null; created_at?: string };
type Kind = MediaItem['kind'];
const KIND: Record<Kind, string> = { video: '영상', image: '사진', audio: '음악 · 음성' };
const ACCEPT: Record<Kind, string> = { video: 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v', image: 'image/*', audio: 'audio/*,.mp3,.wav,.m4a' };
const audioSec = (f: File) => new Promise<number | undefined>((ok) => { const u = URL.createObjectURL(f), a = new Audio(); const d = (v?: number) => { URL.revokeObjectURL(u); ok(v); }; a.onloadedmetadata = () => d(isFinite(a.duration) ? Number(a.duration.toFixed(2)) : undefined); a.onerror = () => d(); a.src = u; setTimeout(() => d(), 8000); });

/** 브라우저 → Supabase 저장소로 바로 올리고 광고 보관함에 등록 */
export async function uploadMedia(file: File, note = ''): Promise<MediaItem> {
  const u = await api('/api/ads', { action: 'upload_url', filename: file.name, size: file.size });
  const [meta, up] = await Promise.all([u.kind === 'audio' ? audioSec(file).then((duration) => ({ duration })) : probe(file), sbBrowser().storage.from('media').uploadToSignedUrl(u.path, u.token, file, { contentType: file.type || undefined })]);
  if (up.error) throw new Error(`업로드 실패: ${up.error.message}`);
  return (await api('/api/ads', { action: 'media_add', path: u.path, name: file.name, mime: file.type, size: file.size, note, ...meta })).item;
}

/** 보관함 — 올린 파일을 보고 고름. 공장에서 쓴 자료와 완성된 숏폼도 불러옴 */
export default function MediaPicker({ kinds, current, mayWork = true, onPick }: { kinds: Kind[]; current?: string; mayWork?: boolean; onPick?: (x: MediaItem) => void }) {
  const [kind, setKind] = useState<Kind>(kinds[0]);
  const [src, setSrc] = useState('ads');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [more, setMore] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [note, setNote] = useState('');
  const seq = useRef(0);
  const load = async (append = false) => {
    const n = ++seq.current;
    if (!append) setItems(null);
    try {
      const r = await api(`/api/ads?${new URLSearchParams({ media: kind, src, ...(q ? { q } : {}), ...(append && more ? { before: more } : {}) })}`);
      if (n !== seq.current) return;
      setItems((x) => (append ? [...(x || []), ...r.items] : r.items)); setMore(r.more);
    } catch (e: any) { if (n === seq.current) { setItems([]); setMsg(`⚠ ${e.message}`); } }
  };
  useEffect(() => { load(); }, [kind, src]);
  const upload = async (files: FileList | File[]) => {
    const list = [...files]; let last: MediaItem | null = null, fail = '';
    for (const [i, f] of list.entries()) {
      setMsg(`올리는 중 ${i + 1}/${list.length}: ${f.name}`);
      try { last = await uploadMedia(f, note); } catch (e: any) { fail = `⚠ ${f.name}: ${e.message}`; }
    }
    setMsg(fail || `${list.length}개를 보관함에 올렸습니다`);
    if (last && kinds.includes(last.kind) && (last.kind !== kind || src !== 'ads')) { setKind(last.kind); setSrc('ads'); } else load();
  };
  const editNote = async (x: MediaItem) => {
    const v = prompt('무엇이 나오는 자료인지 적어 주세요. AI 가 버전별로 어울리는 자료를 고를 때 읽습니다.', x.note || '');
    if (v == null) return;
    try { await api('/api/ads', { action: 'media_note', id: x.id, note: v }); setItems((s) => (s || []).map((y) => (y.id === x.id ? { ...y, note: v } : y))); } catch (e: any) { setMsg(`⚠ ${e.message}`); }
  };
  const del = async (x: MediaItem) => {
    if (!confirm(`"${x.name || '이 파일'}"을 보관함에서 지울까요?`)) return;
    try { await api('/api/ads', { action: 'media_delete', id: x.id }); setItems((s) => (s || []).filter((y) => y.id !== x.id)); } catch (e: any) { setMsg(`⚠ ${e.message}`); }
  };
  return (
    <div className="ad-lib" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (mayWork && e.dataTransfer.files.length) upload(e.dataTransfer.files); }}>
      <div className="row">
        {kinds.length > 1 && kinds.map((k) => <button key={k} className={kind === k ? 'pri' : ''} onClick={() => { setKind(k); if (k === 'audio') setSrc('ads'); }}>{KIND[k]}</button>)}
        {kind !== 'audio' && <select value={src} onChange={(e) => setSrc(e.target.value)} aria-label="어디서 고를지">
          <option value="ads">올린 파일</option><option value="factory">공장에서 쓴 자료</option>{kind === 'video' && <option value="done">완성된 숏폼</option>}
        </select>}
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} placeholder="이름 · 설명 검색" style={{ flex: 1, minWidth: 110 }} />
        <button onClick={() => load()}>찾기</button>
      </div>
      {mayWork && <div className="row">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="올릴 자료 설명 (예: 금속가공 공장, 용접 장면)" style={{ flex: 1, minWidth: 160 }} />
        <label className="ad-file">＋ 파일 올리기<input type="file" multiple accept={kinds.map((k) => ACCEPT[k]).join(',')} onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ''; }} /></label>
      </div>}
      {msg && <p className={msg.startsWith('⚠') ? 'over' : 'mute'} role="status">{msg}</p>}
      {items === null ? <p className="mute">불러오는 중…</p> : !items.length ? <p className="mute">{src === 'ads' ? '아직 올린 파일이 없습니다. 파일을 끌어다 놓아도 됩니다.' : '자료가 없습니다.'}</p> : (
        <div className={kind === 'audio' ? 'ad-au' : 'ad-grid'}>
          {items.map((x) => (
            <div key={x.id} className={`ad-it ${current && current === x.url ? 'on' : ''}`}>
              <button className="ad-pick" disabled={!onPick} onClick={() => onPick?.(x)} title={x.note || x.name || ''}>
                {x.kind === 'video' ? <video src={`${x.url}#t=0.5`} muted playsInline preload="metadata" onMouseEnter={(e) => e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} /> : x.kind === 'image' ? <img src={x.url} alt="" loading="lazy" /> : null}
                <span>{x.name || '이름 없음'}{x.duration ? ` · ${Math.round(Number(x.duration))}초` : ''}</span>
                {x.note && x.note !== x.name && <small>{x.note}</small>}
              </button>
              {x.kind === 'audio' && <audio src={x.url} controls preload="none" />}
              {src === 'ads' && mayWork && <div className="ad-act"><button onClick={() => editNote(x)}>설명</button><button onClick={() => del(x)}>삭제</button></div>}
            </div>
          ))}
        </div>
      )}
      {more && <button onClick={() => load(true)}>더 보기</button>}
      <style>{`
        #tpf-admin .ad-lib{display:grid;gap:8px;border:1px solid var(--line);border-radius:10px;padding:10px;background:#fafbfe}
        #tpf-admin .ad-lib p{margin:0}
        #tpf-admin .ad-file{position:relative;overflow:hidden;padding:8px 14px;border-radius:8px;background:var(--pri);color:#fff;cursor:pointer;display:inline-block}
        #tpf-admin .ad-file input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}
        #tpf-admin .ad-file:focus-within{outline:3px solid var(--acc)}
        #tpf-admin .ad-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;max-height:380px;overflow:auto}
        #tpf-admin .ad-au{display:grid;gap:6px;max-height:320px;overflow:auto}
        #tpf-admin .ad-it{background:#fff;border:2px solid var(--line);border-radius:10px;padding:4px;min-width:0}
        #tpf-admin .ad-it.on{border-color:var(--pri)}
        #tpf-admin .ad-pick{display:grid;gap:3px;width:100%;border:0;padding:0;text-align:left;font-size:12px;cursor:pointer}
        #tpf-admin .ad-pick:disabled{opacity:1;cursor:default}
        #tpf-admin .ad-pick video,#tpf-admin .ad-pick img{width:100%;max-width:none;aspect-ratio:16/10;object-fit:cover;border-radius:6px;background:#0b1220;display:block}
        #tpf-admin .ad-pick span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        #tpf-admin .ad-pick small{color:var(--mute);max-height:2.6em;overflow:hidden}
        #tpf-admin .ad-act{display:flex;gap:4px;margin-top:4px}
        #tpf-admin .ad-act button{flex:1;padding:4px;font-size:12px}
        #tpf-admin .ad-it audio{width:100%;height:34px}
      `}</style>
    </div>
  );
}
