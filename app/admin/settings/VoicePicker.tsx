'use client';
import { useEffect, useRef, useState } from 'react';
import ElevenPicker from './ElevenPicker';

/**
 * 제공자별 모델 · 목소리 고르기 (직접 입력 없이 목록에서 선택)
 * 설정 › AI 목소리 · 작업대/편집기 '이 영상 목소리' 공용 — v 는 설정 키(voice_id · tts_model · google_voice …)
 */
type Opt = { id: string; name: string; desc?: string; preview?: string | null; cover?: string | null; uses?: number | null };
const cache: Record<string, any> = {};
async function cat(qs: string, keep = true) {
  if (keep && cache[qs]) return cache[qs];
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

type Scope = 'public' | 'mine' | 'used';
function FishPicker({ v, onChange }: { v: any; onChange: (p: any) => void }) {
  const [models, setModels] = useState<any[]>([]);
  const [tab, setTab] = useState<Scope>('public');
  const [q, setQ] = useState('');
  const [done, setDone] = useState(''); // 지금 목록을 만든 검색어
  const [gender, setGender] = useState('');
  const [list, setList] = useState<(Opt & { gone?: boolean })[] | null>(null);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState('');
  const seq = useRef(0);
  const { playing, play } = usePlay();
  const load = async (t: Scope, qq = '', g = '', pg = 1) => {
    const n = ++seq.current; // 늦게 온 이전 검색 결과가 새 목록을 덮지 않게
    if (pg === 1) setList(null);
    setErr(''); setTab(t); setDone(qq); setGender(g); setPage(pg);
    const j = await cat(`provider=fish&scope=${t}${t === 'public' ? `&page=${pg}${qq ? `&q=${encodeURIComponent(qq)}` : ''}${g ? `&gender=${g}` : ''}` : ''}`, t !== 'used').catch((e) => ({ error: e.message }));
    if (n !== seq.current) return;
    if (j.models) setModels(j.models);
    setList((old) => (pg === 1 ? j.voices || [] : [...(old || []), ...(j.voices || []).filter((x: Opt) => !old?.some((y) => y.id === x.id))]));
    setMore(t === 'public' && !!j.more); if (j.error) setErr(j.error);
  };
  useEffect(() => { load('public'); }, []);
  const cur = v.tts_model && models.some((m) => m.id === v.tts_model) ? v.tts_model : '';
  const T = (t: Scope, l: string) => <button type="button" className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => load(t, t === 'public' ? q.trim() : '', t === 'public' ? gender : '')}>{l}</button>;
  const find = () => load('public', q.trim(), gender);
  return (
    <div className="vpk">
      <label>모델
        <select value={cur} onChange={(e) => onChange({ tts_model: e.target.value })}>
          <option value="">기본 (S2.1 Pro)</option>
          {models.map((m) => <option key={m.id} value={m.id}>{m.label}{m.note ? ` — ${m.note}` : ''}</option>)}
        </select>
      </label>
      {v.tts_model && !models.some((m) => m.id === v.tts_model) && models.length > 0 && <span className="bad">저장된 모델 「{v.tts_model}」은 지금 쓸 수 없어 기본 모델로 읽습니다 — 다시 고르세요</span>}
      <div className="vpk-now">선택한 목소리: <b>{v.fish_voice_name || (v.voice_id ? v.voice_id.slice(0, 10) + '…' : '기본 목소리')}</b></div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{T('public', '목소리 찾기')}{T('mine', '내 목소리')}{T('used', '광고에 쓴 목소리')}</div>
      {tab === 'public' && <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <input aria-label="목소리 검색" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); find(); } }} placeholder="검색 (예: 아나운서, 차분한 여성)" style={{ flex: 1, minWidth: 140 }} />
        <select aria-label="성별" value={gender} style={{ width: 'auto' }} onChange={(e) => load('public', q.trim(), e.target.value)}><option value="">전체</option><option value="female">여성</option><option value="male">남성</option></select>
        <button type="button" onClick={find}>찾기</button>
      </div>}
      {err && <span className="bad">{err}</span>}
      {list && list.length > 0 && <span className="mute" style={{ fontSize: 12 }}>{tab === 'public' ? (done ? `"${done}" 검색 결과 ` : '많이 쓰인 한국어 목소리 ') : ''}{list.length}개</span>}
      <div className="vpk-list">
        {list === null && <span className="mute">불러오는 중…</span>}
        {list?.map((x) => { const on = v.voice_id === x.id; return (
          <div key={x.id} data-voice={x.id} className={`vpk-it ${on ? 'on' : ''}`}>
            {x.cover ? <img src={x.cover} alt="" /> : <span className="vpk-ph" />}
            <div style={{ minWidth: 0, flex: 1 }}><b>{x.name}</b><div className="mute">{x.desc}{x.uses ? ` · ${x.uses.toLocaleString()}회` : ''}</div></div>
            <button type="button" aria-label={`${x.name} 미리 듣기`} disabled={!x.preview} onClick={() => play(x.id, x.preview)}>{playing === x.id ? '■' : '▶'}</button>
            <button type="button" aria-pressed={on} disabled={x.gone} className={on ? 'pri' : ''} onClick={() => onChange({ voice_id: x.id, fish_voice_name: x.name })}>{on ? '선택됨' : '선택'}</button>
          </div>); })}
        {list && !list.length && !err && <span className="mute">{tab === 'mine' ? '내 Fish Audio 계정에 만든 목소리가 없습니다' : tab === 'used' ? '아직 광고에 쓴 목소리가 없습니다' : '찾은 목소리가 없습니다. 다른 말로 찾아 보세요'}</span>}
        {list && more && <button type="button" onClick={() => load('public', done, gender, page + 1)}>더 보기</button>}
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
  #tpf-admin .vpk button.on{background:var(--pri,#2b6cdf);color:#fff;border-color:var(--pri,#2b6cdf)}
  .vpk-now{font-size:14px;padding:8px 10px;border-radius:8px;background:#eef2ff}
  .vpk-list{display:grid;gap:4px;max-height:360px;overflow:auto;border:1px solid var(--line,#e5e9f2);border-radius:8px;padding:6px}
  .vpk-it{display:flex;gap:8px;align-items:center;padding:4px;border-radius:6px;font-size:13px}
  .vpk-it.on{background:#eef2ff}
  .vpk-it img,.vpk-ph{width:34px;height:34px;border-radius:50%;object-fit:cover;background:#eef2f8;display:grid;place-items:center;flex:none}
  .vpk-it .mute{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;
