'use client';
import { useEffect, useRef, useState } from 'react';
import { sbBrowser } from '@/lib/supabase/client';
import { api } from '@/lib/api';
import { MOODS } from '@/lib/bgm';

/** 설정 > BGM 라이브러리 — 올리기 · 이름/종류/음량 수정 · 켜기/끄기 · 삭제 · 미리 듣기 */
export default function BgmPanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [mood, setMood] = useState('serious');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState('');
  const [edit, setEdit] = useState<Record<string, any>>({});
  const file = useRef<HTMLInputElement>(null);
  const load = () => api('/api/bgm?all=1').then((d) => setList(d.tracks || [])).catch((e) => setMsg(`⚠ ${e.message}`));
  useEffect(() => { load(); }, []);

  const upload = async (files: FileList) => {
    const sb = sbBrowser();
    for (const f of Array.from(files)) {
      setBusy(`올리는 중: ${f.name}`);
      const path = `bgm/${Date.now()}-${f.name.replace(/[^\w.-]/g, '_')}`;
      const { error } = await sb.storage.from('media').upload(path, f, { contentType: f.type || 'audio/mpeg' });
      if (error) { setMsg(`⚠ ${f.name}: ${error.message}`); continue; }
      const url = sb.storage.from('media').getPublicUrl(path).data.publicUrl;
      await api('/api/bgm', { action: 'add', title: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(), mood, url }).catch((e) => setMsg(`⚠ ${e.message}`));
    }
    setBusy(''); if (file.current) file.current.value = ''; load();
  };
  const update = async (id: string, patch: any) => {
    setBusy(id);
    try { await api('/api/bgm', { action: 'update', id, ...patch }); setEdit((e) => { const n = { ...e }; delete n[id]; return n; }); await load(); }
    catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  const del = async (t: any) => {
    if (!confirm(`"${t.title}" 을(를) 삭제할까요?${t.used ? `\n이 곡을 지정한 콘텐츠 ${t.used}편은 자동 선택으로 돌아갑니다.` : ''}\n저장소의 음원 파일도 함께 지워집니다.`)) return;
    setBusy(t.id);
    try { await api('/api/bgm', { action: 'delete', id: t.id }); await load(); } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  const shown = (list || []).filter((t) => !filter || t.mood === filter);
  const defVol = v.bgm_volume ?? 0.12;

  return (
    <div className="card" id="tpf-bgm">
      <h2>🎵 BGM 라이브러리 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>{list ? `${list.length}곡` : ''}</span></h2>
      <p className="mute" style={{ marginTop: -6 }}>저작권 확인된 음원만 올리세요. 렌더할 때 기획 무드와 같은 종류의 곡을 자동으로 고르고(작업대 · 편집기에서 직접 지정 가능), 내레이션 아래 음량으로 깝니다.</p>

      <div className="bg-up">
        <label>올릴 곡의 종류 <select value={mood} onChange={(e) => setMood(e.target.value)}>{Object.entries(MOODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <input ref={file} type="file" accept="audio/*" multiple onChange={(e) => e.target.files?.length && upload(e.target.files)} />
        <label className="bg-def">공장 기본 음량 <b>{Math.round(defVol * 100)}%</b>
          <input type="range" min={0} max={0.5} step={0.01} value={defVol} onChange={(e) => setV({ ...v, bgm_volume: Number(e.target.value) })} />
          <button onClick={onSave}>저장</button>
        </label>
      </div>
      {busy && !busy.match(/^[0-9a-f-]{36}$/) && <p className="mute">{busy}</p>}
      {msg && <p className="bad" onClick={() => setMsg('')}>{msg}</p>}

      <div className="tabs-pill" style={{ margin: '10px 0' }}>
        <button className={!filter ? 'on' : ''} onClick={() => setFilter('')}>전체 <b>{list?.length ?? 0}</b></button>
        {Object.entries(MOODS).map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l} <b>{(list || []).filter((t) => t.mood === k).length}</b></button>)}
      </div>

      <div className="bg-list">
        {shown.map((t) => {
          const e = edit[t.id];
          const vol = t.volume ?? null;
          return (
            <div key={t.id} className={`bg-row ${t.active ? '' : 'off'}`}>
              <div className="bg-main">
                {e ? (
                  <input autoFocus value={e.title} onChange={(x) => setEdit({ ...edit, [t.id]: { ...e, title: x.target.value } })}
                    onKeyDown={(x) => { if (x.key === 'Enter') update(t.id, { title: e.title }); if (x.key === 'Escape') setEdit((m) => { const n = { ...m }; delete n[t.id]; return n; }); }} />
                ) : (
                  <b title="눌러서 이름 바꾸기" onClick={() => setEdit({ ...edit, [t.id]: { title: t.title } })} style={{ cursor: 'text' }}>{t.title} <span className="mute" style={{ fontWeight: 400 }}>✎</span></b>
                )}
                <div className="bg-meta">
                  <select value={t.mood} disabled={busy === t.id} onChange={(x) => update(t.id, { mood: x.target.value })}>{Object.entries(MOODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <label className="bg-vol">음량 {vol == null ? <span className="mute">기본 {Math.round(defVol * 100)}%</span> : <b>{Math.round(vol * 100)}%</b>}
                    <input type="range" min={0} max={0.5} step={0.01} defaultValue={vol ?? defVol} onMouseUp={(x) => update(t.id, { volume: Number((x.target as HTMLInputElement).value) })} onTouchEnd={(x) => update(t.id, { volume: Number((x.target as HTMLInputElement).value) })} />
                    {vol != null && <a href="#" onClick={(x) => { x.preventDefault(); update(t.id, { volume: null }); }}>기본값</a>}
                  </label>
                  {t.used > 0 && <span className="mute">지정 {t.used}편</span>}
                </div>
              </div>
              <audio src={t.url} controls preload="none" />
              <div className="bg-act">
                {e && <button className="pri" onClick={() => update(t.id, { title: e.title })}>이름 저장</button>}
                <button disabled={busy === t.id} onClick={() => update(t.id, { active: !t.active })}>{t.active ? '사용 중' : '꺼짐'}</button>
                <button className="danger" disabled={busy === t.id} onClick={() => del(t)}>삭제</button>
              </div>
            </div>
          );
        })}
        {list && !shown.length && <p className="mute">곡이 없습니다. 위에서 올려 주세요.</p>}
      </div>
      <style>{`
        #tpf-bgm .bg-up{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;padding:12px;border:1px dashed var(--line);border-radius:10px}
        #tpf-bgm .bg-def{display:flex;align-items:center;gap:8px;margin-left:auto}
        #tpf-bgm .bg-list{display:flex;flex-direction:column;gap:8px}
        #tpf-bgm .bg-row{display:grid;grid-template-columns:minmax(0,1fr) 260px auto;gap:12px;align-items:center;border:1px solid var(--line);border-radius:10px;padding:10px 12px}
        #tpf-bgm .bg-row.off{opacity:.55}
        #tpf-bgm .bg-main input{width:100%}
        #tpf-bgm .bg-meta{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin-top:6px;font-size:13px}
        #tpf-bgm .bg-vol{display:flex;align-items:center;gap:6px}
        #tpf-bgm .bg-vol input{width:110px}
        #tpf-bgm audio{width:100%;height:34px}
        #tpf-bgm .bg-act{display:flex;gap:6px}
        #tpf-bgm button.danger{color:#b91c1c;border-color:#fecaca}
        @media (max-width:760px){#tpf-bgm .bg-row{grid-template-columns:1fr}#tpf-bgm .bg-def{margin-left:0;width:100%}#tpf-bgm .bg-def input{flex:1}#tpf-bgm .bg-up input[type=file]{width:100%}}
      `}</style>
    </div>
  );
}
