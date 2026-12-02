'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * ElevenLabs 목소리 · 모델 고르기 — 설정 > AI 목소리, 작업대(이 영상만 목소리)에서 같이 씀.
 * 모델: 계정에서 쓸 수 있는 TTS 모델 실시간 목록 / 목소리: 내 라이브러리 + 공개 라이브러리(한국어) 검색 · 미리 듣기 · 추가
 */
type V = { eleven_voice_id?: string; eleven_voice_name?: string; eleven_model?: string };

export default function ElevenPicker({ v, onChange, canAdd = true }: { v: V; onChange: (patch: V) => void; canAdd?: boolean }) {
  const [models, setModels] = useState<any[] | null>(null);
  const [mine, setMine] = useState<any[] | null>(null);
  const [shared, setShared] = useState<any[] | null>(null);
  const [tab, setTab] = useState<'mine' | 'shared'>('mine');
  const [q, setQ] = useState('');
  const [gender, setGender] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const au = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState('');

  const get = async (kind: string, extra = '') => {
    const r = await fetch(`/api/tts/eleven?kind=${kind}${extra}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `실패 ${r.status}`);
    return j;
  };
  const loadBase = () => {
    setErr('');
    get('models').then((j) => setModels(j.models)).catch((e) => setErr(e.message));
    get('voices').then((j) => setMine(j.voices)).catch((e) => setErr(e.message));
  };
  const search = () => { setBusy('search'); get('shared', `&q=${encodeURIComponent(q)}&gender=${gender}`).then((j) => setShared(j.voices)).catch((e) => setErr(e.message)).finally(() => setBusy('')); };
  useEffect(() => { loadBase(); }, []);
  useEffect(() => { if (tab === 'shared' && !shared) search(); }, [tab]);

  const play = (id: string, url?: string) => {
    if (!url) return;
    if (playing === id) { au.current?.pause(); setPlaying(''); return; }
    au.current?.pause();
    au.current = new Audio(url); au.current.play().catch(() => {}); au.current.onended = () => setPlaying('');
    setPlaying(id);
  };
  const add = async (x: any) => {
    setBusy(x.id);
    try {
      const r = await fetch('/api/tts/eleven', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', owner: x.owner, id: x.id, name: x.name }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onChange({ eleven_voice_id: j.voice_id, eleven_voice_name: x.name });
      get('voices').then((jj) => setMine(jj.voices)).catch(() => {});
    } catch (e: any) { setErr(e.message); }
    setBusy('');
  };
  const cur = v.eleven_model || 'eleven_multilingual_v2';
  const list = tab === 'mine' ? mine : shared;

  return (
    <div className="ep">
      <div className="ep-h"><b>모델</b>{err && <span className="bad">⚠ {err}</span>}<button onClick={loadBase}>↻ 새로고침</button></div>
      <div className="ep-models">
        {(models || []).map((m) => (
          <label key={m.id} className={`ep-m ${cur === m.id ? 'on' : ''}`} title={m.desc}>
            <input type="radio" checked={cur === m.id} onChange={() => onChange({ eleven_model: m.id })} />
            <span><b>{m.name}</b> {m.ko ? <span className="tag approved">한국어</span> : <span className="tag">한국어 ✕</span>}{m.cost != null && m.cost !== 1 && <span className="mute"> · 비용 ×{m.cost}</span>}
              <small>{m.id}</small></span>
          </label>
        ))}
        {!models && !err && <span className="mute">모델 불러오는 중…</span>}
      </div>

      <div className="ep-h" style={{ marginTop: 12 }}>
        <b>목소리</b>
        <span className="mute">{v.eleven_voice_id ? `선택: ${v.eleven_voice_name || ''} (${v.eleven_voice_id})` : '아직 선택 안 함'}</span>
      </div>
      <div className="tabs-pill">
        <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>내 라이브러리 <b>{mine?.length ?? '·'}</b></button>
        <button className={tab === 'shared' ? 'on' : ''} onClick={() => setTab('shared')}>공개 라이브러리 (한국어)</button>
      </div>
      {tab === 'shared' && (
        <div className="row" style={{ margin: '8px 0', gap: 6 }}>
          <input placeholder="검색 (예: news, narrator, calm)" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} style={{ flex: 1, minWidth: 140 }} />
          <select value={gender} onChange={(e) => setGender(e.target.value)}><option value="">성별 전체</option><option value="male">남성</option><option value="female">여성</option></select>
          <button onClick={search} disabled={busy === 'search'}>{busy === 'search' ? '…' : '찾기'}</button>
        </div>
      )}
      <div className="ep-voices">
        {(list || []).map((x) => {
          const on = v.eleven_voice_id === x.id;
          return (
            <div key={x.id} className={`ep-v ${on ? 'on' : ''}`}>
              <button className="ep-play" onClick={() => play(x.id, x.preview)} disabled={!x.preview} aria-label="미리 듣기">{playing === x.id ? '■' : '▶'}</button>
              <div className="ep-vt"><b>{x.name}</b><small>{[x.gender, x.age, x.accent, x.desc || x.category].filter(Boolean).join(' · ')}</small></div>
              {tab === 'mine' || on
                ? <button className={on ? 'pri' : ''} onClick={() => onChange({ eleven_voice_id: x.id, eleven_voice_name: x.name })}>{on ? '선택됨' : '선택'}</button>
                : <button disabled={!canAdd || busy === x.id} onClick={() => add(x)} title="내 라이브러리에 추가하고 선택">{busy === x.id ? '…' : '추가 + 선택'}</button>}
            </div>
          );
        })}
        {list && !list.length && <p className="mute">목록이 비어 있습니다.</p>}
        {!list && !err && <p className="mute">불러오는 중…</p>}
      </div>
      <details style={{ marginTop: 8 }}>
        <summary className="mute">ID 직접 입력</summary>
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <input value={v.eleven_voice_id || ''} onChange={(e) => onChange({ eleven_voice_id: e.target.value.trim(), eleven_voice_name: '' })} placeholder="보이스 ID" style={{ flex: 1 }} />
          <input value={v.eleven_model || ''} onChange={(e) => onChange({ eleven_model: e.target.value.trim() })} placeholder="모델 ID (eleven_multilingual_v2)" style={{ flex: 1 }} />
        </div>
      </details>
      <style>{`
        .ep .ep-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}
        .ep .ep-h button{margin-left:auto}
        .ep .ep-models{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px}
        .ep .ep-m{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:8px 10px;cursor:pointer;font-size:13px}
        .ep .ep-m.on{border-color:var(--pri);background:#eef2ff}
        .ep .ep-m small{display:block;color:var(--mute);font-size:11px}
        .ep .ep-voices{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px;max-height:340px;overflow:auto;margin-top:8px}
        .ep .ep-v{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:10px;padding:7px 9px}
        .ep .ep-v.on{border-color:var(--pri);background:#eef2ff}
        .ep .ep-play{width:34px;height:34px;border-radius:50%;flex:none;padding:0}
        .ep .ep-vt{flex:1;min-width:0}
        .ep .ep-vt b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13.5px}
        .ep .ep-vt small{display:block;color:var(--mute);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      `}</style>
    </div>
  );
}
