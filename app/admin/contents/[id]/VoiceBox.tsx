'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import ElevenPicker from '../../settings/ElevenPicker';

/**
 * 이 영상만 목소리 바꾸기 — design.voice 에 저장, 렌더할 때 공장 설정보다 우선.
 * 작업대(08 렌더) · 영상 편집기(소리 탭)에서 같이 씀.
 */
const PROVIDERS: [string, string][] = [['', '공장 설정 그대로'], ['elevenlabs', 'ElevenLabs'], ['google', 'Google'], ['fish', 'Fish Audio'], ['openai', 'OpenAI'], ['oss', '오픈소스']];
const GOOGLE = ['ko-KR-Chirp3-HD-Charon', 'ko-KR-Chirp3-HD-Fenrir', 'ko-KR-Chirp3-HD-Orus', 'ko-KR-Chirp3-HD-Puck', 'ko-KR-Chirp3-HD-Aoede', 'ko-KR-Chirp3-HD-Kore', 'ko-KR-Chirp3-HD-Leda', 'ko-KR-Chirp3-HD-Zephyr', 'ko-KR-Neural2-A', 'ko-KR-Neural2-B', 'ko-KR-Neural2-C'];

export default function VoiceBox({ contentId, design, onSaved, mayWork, sample, compact }: { contentId: string; design: any; onSaved?: (voice: any) => void; mayWork: boolean; sample?: string; compact?: boolean }) {
  const [v, setV] = useState<any>(design?.voice || {});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(!!design?.voice?.tts_provider);
  const au = useRef<HTMLAudioElement>(null);
  useEffect(() => { setV(design?.voice || {}); }, [design?.voice]);
  const dirty = JSON.stringify(v) !== JSON.stringify(design?.voice || {});
  const set = (p: any) => setV((x: any) => ({ ...x, ...p }));

  const save = async () => {
    setBusy('save'); setMsg('');
    const voice = v.tts_provider ? v : null;
    try {
      await api(`/api/contents/${contentId}`, { video_edit: { design: { voice } } }, 'PATCH');
      setMsg(voice ? '저장했습니다 — 다음 렌더부터 이 목소리로 읽습니다' : '공장 설정 목소리로 되돌렸습니다');
      onSaved?.(voice);
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  const listen = async () => {
    setBusy('play'); setMsg('');
    try {
      const r = await fetch('/api/tts/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: sample, provider: v.tts_provider || undefined, settings: v }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `실패 ${r.status}`);
      const url = URL.createObjectURL(await r.blob());
      if (au.current) { au.current.src = url; au.current.play().catch(() => {}); }
      setMsg(`▶ ${decodeURIComponent(r.headers.get('x-tts-model') || '')}`);
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };

  const label = v.tts_provider ? `${PROVIDERS.find((p) => p[0] === v.tts_provider)?.[1]}${v.tts_provider === 'elevenlabs' && v.eleven_voice_name ? ` · ${v.eleven_voice_name}` : v.tts_provider === 'google' && v.google_voice ? ` · ${v.google_voice}` : ''}` : '공장 설정 그대로';
  return (
    <div className={compact ? 'vbx' : 'card vbx'}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <b>🎙 이 영상 목소리 <span className="mute" style={{ fontWeight: 400 }}>— {label}</span></b>
        <button onClick={() => setOpen(!open)}>{open ? '접기' : '바꾸기'}</button>
      </div>
      {open && (
        <div style={{ marginTop: 8 }}>
          <div className="tabs-pill" style={{ marginBottom: 8 }}>
            {PROVIDERS.map(([k, l]) => <button key={k} className={(v.tts_provider || '') === k ? 'on' : ''} disabled={!mayWork} onClick={() => set({ tts_provider: k || undefined })}>{l}</button>)}
          </div>
          {v.tts_provider === 'elevenlabs' && <ElevenPicker v={v} onChange={set} canAdd={mayWork} />}
          {v.tts_provider === 'google' && (
            <label>목소리 <input list="vb-g" value={v.google_voice || ''} onChange={(e) => set({ google_voice: e.target.value.trim() })} placeholder="ko-KR-Chirp3-HD-Charon" /><datalist id="vb-g">{GOOGLE.map((x) => <option key={x} value={x} />)}</datalist></label>
          )}
          {v.tts_provider === 'fish' && <label>보이스 ID <input value={v.voice_id || ''} onChange={(e) => set({ voice_id: e.target.value.trim() })} placeholder="fish.audio reference_id" /></label>}
          {v.tts_provider === 'openai' && <label>목소리 <input value={v.openai_tts_voice || ''} onChange={(e) => set({ openai_tts_voice: e.target.value.trim() })} placeholder="alloy · marin · cedar …" /></label>}
          {v.tts_provider && (
            <label className="row" style={{ gap: 6, marginTop: 8 }}>말 속도 <input type="number" step={0.05} min={0.7} max={1.5} style={{ width: 80 }} value={v.tts_speed ?? ''} placeholder="설정값" onChange={(e) => set({ tts_speed: e.target.value ? Number(e.target.value) : undefined })} /></label>
          )}
          <div className="row" style={{ marginTop: 10, gap: 6 }}>
            <button disabled={!!busy} onClick={listen}>{busy === 'play' ? '만드는 중…' : '▶ 첫 장면 대사로 듣기'}</button>
            {mayWork && <button className="pri" disabled={!!busy || !dirty} onClick={save}>{busy === 'save' ? '저장 중…' : '저장'}</button>}
          </div>
          {msg && <p className={msg.startsWith('⚠') ? 'bad' : 'mute'} style={{ margin: '6px 0 0' }}>{msg}</p>}
          <audio ref={au} controls style={{ width: '100%', marginTop: 6, height: 34 }} />
        </div>
      )}
    </div>
  );
}
