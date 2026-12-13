'use client';
import { useEffect, useRef, useState } from 'react';
import ElevenPicker from './ElevenPicker';

/**
 * 제공자별 모델 · 목소리 고르기 (직접 입력 없이 목록에서 선택)
 * 설정 › AI 목소리 · 작업대/편집기 '이 영상 목소리' 공용 — v 는 설정 키(voice_id · tts_model · google_voice …)
 */
type Opt = { id: string; name: string; desc?: string; preview?: string | null; cover?: string | null; uses?: number | null };
const cache: Record<string, any> = {};
async function cat(qs: string) {
  if (cache[qs]) return cache[qs];
  const r = await fetch(`/api/tts/catalog?${qs}`, { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (r.ok && !j.error) cache[qs] = j;
  return j;
}

export default function VoicePicker({ provider, v, onChange, canAdd = true }: { provider: string; v: any; onChange: (patch: any) => void; canAdd?: boolean }) {
  if (provider === 'elevenlabs') return <ElevenPicker v={v} onChange={onChange} canAdd={canAdd} />;
  if (provider === 'fish') return <FishPicker v={v} onChange={onChange} />;
  if (provider === 'google') return <GooglePicker v={v} onChange={onChange} />;
  if (provider === 'openai') return <OpenAIPicker v={v} onChange={onChange} />;
  if (provider === 'oss') return (
    <div className="vpk">
      <label>모델 <input value={v.oss_tts_model || ''} onChange={(e) => onChange({ oss_tts_model: e.target.value.trim() })} placeholder="서버 모델명 (예: kokoro)" /></label>
      <label>목소리 <input value={v.oss_tts_voice || ''} onChange={(e) => onChange({ oss_tts_voice: e.target.value.trim() })} placeholder="서버 목소리 이름" /></label>
      <span className="mute">직접 운영하는 서버라 목록을 받아올 수 없어 이름을 적습니다</span>
    </div>
  );
  return null;
}

function usePlay() {
  const au = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState('');
  const play = (id: string, url?: string | null) => {
    if (!url) return;
    if (playing === id) { au.current?.pause(); setPlaying(''); return; }
    au.current?.pause(); au.current = new Audio(url); au.current.play().catch(() => {}); au.current.onended = () => setPlaying(''); setPlaying(id);
  };
  return { playing, play };
}

function FishPicker({ v, onChange }: { v: any; onChange: (p: any) => void }) {
  const [models, setModels] = useState<any[]>([]);
  const [tab, setTab] = useState<'mine' | 'public'>('mine');
  const [q, setQ] = useState('');
  const [list, setList] = useState<Opt[] | null>(null);
  const [err, setErr] = useState('');
  const { playing, play } = usePlay();
  const load = async (t = tab, qq = q) => {
    setList(null); setErr('');
    const j = await cat(`provider=fish&scope=${t}${t === 'public' && qq ? `&q=${encodeURIComponent(qq)}` : ''}`);
    setModels(j.models || []); setList(j.voices || []); if (j.error) setErr(j.error);
    if (t === 'mine' && !(j.voices || []).length && !j.error) { setTab('public'); load('public', qq); }
  };
  useEffect(() => { load(); }, []);
  const cur = v.tts_model && models.some((m) => m.id === v.tts_model) ? v.tts_model : '';
  return (
    <div className="vpk">
      <label>모델
        <select value={cur} onChange={(e) => onChange({ tts_model: e.target.value })}>
          <option value="">기본 (S2.1 Pro)</option>
          {models.map((m) => <option key={m.id} value={m.id}>{m.label}{m.note ? ` — ${m.note}` : ''}</option>)}
        </select>
      </label>
      {v.tts_model && !models.some((m) => m.id === v.tts_model) && models.length > 0 && <span className="bad">저장된 모델 「{v.tts_model}」은 지금 쓸 수 없어 기본 모델로 읽습니다 — 다시 고르세요</span>}
      <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
        <b style={{ fontSize: 13 }}>목소리</b>
        <button className={tab === 'mine' ? 'on' : ''} onClick={() => { setTab('mine'); load('mine'); }}>내 목소리</button>
        <button className={tab === 'public' ? 'on' : ''} onClick={() => { setTab('public'); load('public'); }}>공개 한국어</button>
        {tab === 'public' && <><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load('public', q)} placeholder="검색 (예: 뉴스, 아나운서, 남성)" style={{ flex: 1, minWidth: 120 }} /><button onClick={() => load('public', q)}>찾기</button></>}
        <span className="mute" style={{ fontSize: 12 }}>지금: {v.fish_voice_name || (v.voice_id ? v.voice_id.slice(0, 10) + '…' : '기본 목소리')}</span>
      </div>
      {err && <span className="bad">{err}</span>}
      <div className="vpk-list">
        {list === null && <span className="mute">불러오는 중…</span>}
        {list?.map((x) => (
          <div key={x.id} className={`vpk-it ${v.voice_id === x.id ? 'on' : ''}`}>
            {x.cover ? <img src={x.cover} alt="" /> : <span className="vpk-ph">🎙</span>}
            <div style={{ minWidth: 0, flex: 1 }}><b>{x.name}</b><div className="mute">{x.desc}{x.uses ? ` · ${x.uses.toLocaleString()}회` : ''}</div></div>
            <button disabled={!x.preview} onClick={() => play(x.id, x.preview)}>{playing === x.id ? '■' : '▶'}</button>
            <button className={v.voice_id === x.id ? 'pri' : ''} onClick={() => onChange({ voice_id: x.id, fish_voice_name: x.name })}>{v.voice_id === x.id ? '선택됨' : '선택'}</button>
          </div>
        ))}
        {list && !list.length && !err && <span className="mute">목소리가 없습니다</span>}
      </div>
    </div>
  );
}

function GooglePicker({ v, onChange }: { v: any; onChange: (p: any) => void }) {
  const [voices, setVoices] = useState<Opt[]>([]);
  const [live, setLive] = useState(false);
  useEffect(() => { cat('provider=google').then((j) => { setVoices(j.voices || []); setLive(!!j.live); }); }, []);
  return (
    <div className="vpk">
      <label>목소리
        <select value={v.google_voice || ''} onChange={(e) => onChange({ google_voice: e.target.value, google_lang: 'ko-KR' })}>
          <option value="">기본 (Chirp3 HD · Charon)</option>
          {voices.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          {v.google_voice && !voices.some((x) => x.id === v.google_voice) && <option value={v.google_voice}>{v.google_voice} (저장된 값)</option>}
        </select>
      </label>
      <span className="mute">{live ? 'Google 계정에서 쓸 수 있는 한국어 목소리 실시간 목록' : '기본 목록 (API 키를 넣으면 실시간 목록)'} · Chirp3-HD &gt; Neural2 &gt; WaveNet 순 품질</span>
    </div>
  );
}

function OpenAIPicker({ v, onChange }: { v: any; onChange: (p: any) => void }) {
  const [d, setD] = useState<any>({ models: [], voices: [] });
  useEffect(() => { cat('provider=openai').then(setD); }, []);
  return (
    <div className="vpk">
      <label>모델
        <select value={v.openai_tts_model || ''} onChange={(e) => onChange({ openai_tts_model: e.target.value })}>
          <option value="">기본 (gpt-4o-mini-tts)</option>
          {d.models.map((m: any) => <option key={m.id} value={m.id}>{m.label}{m.note ? ` — ${m.note}` : ''}</option>)}
        </select>
      </label>
      <label>목소리
        <select value={v.openai_tts_voice || ''} onChange={(e) => onChange({ openai_tts_voice: e.target.value })}>
          <option value="">기본 (alloy)</option>
          {d.voices.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <label>말투 지시 <input value={v.openai_tts_instructions || ''} onChange={(e) => onChange({ openai_tts_instructions: e.target.value })} placeholder="차분하고 신뢰감 있는 뉴스 앵커 톤, 숫자는 또박또박" /></label>
    </div>
  );
}

export const VOICE_PICKER_CSS = `
  .vpk{display:grid;gap:6px;margin:6px 0}
  .vpk label{display:grid;grid-template-columns:70px minmax(0,1fr);gap:8px;align-items:center;font-size:13px}
  .vpk select,.vpk input{width:100%}
  .vpk button.on{background:var(--pri,#2b6cdf);color:#fff;border-color:var(--pri,#2b6cdf)}
  .vpk-list{display:grid;gap:4px;max-height:280px;overflow:auto;border:1px solid var(--line,#e5e9f2);border-radius:8px;padding:6px}
  .vpk-it{display:flex;gap:8px;align-items:center;padding:4px;border-radius:6px;font-size:13px}
  .vpk-it.on{background:#eef2ff}
  .vpk-it img,.vpk-ph{width:34px;height:34px;border-radius:50%;object-fit:cover;background:#eef2f8;display:grid;place-items:center;flex:none}
  .vpk-it .mute{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;
