'use client';
import { useEffect, useRef, useState } from 'react';
import { ANCHOR_VOICE } from '@/worker/video/ad-core';
import VoicePicker, { VOICE_PICKER_CSS } from './VoicePicker';

type P = { id: 'fish' | 'elevenlabs' | 'google' | 'openai' | 'oss'; label: string; note: string; ready: boolean };


/**
 * 설정 > AI 목소리 — 제공자 선택 · 예비 순서 · 제공자별 목소리 · 미리 듣기(저장 전 값으로도)
 */
export default function VoicePanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const [ps, setPs] = useState<P[]>([]);
  const [text, setText] = useState('연매출 5억 넘는 제조업 대표님, 올해 시설자금 최대 60억까지 지원받을 수 있습니다.');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => { fetch('/api/tts/preview').then((r) => r.json()).then((d) => setPs(d.providers || [])).catch(() => {}); }, []);

  const provider = v.tts_provider || 'fish';
  const fallback: string[] = v.tts_fallback || [];
  const set = (k: string, val: any) => setV({ ...v, [k]: val });

  const preview = async (only?: string) => {
    setBusy(only || 'chain'); setMsg('');
    try {
      const r = await fetch('/api/tts/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, provider: only, settings: v }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `실패 ${r.status}`);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      if (audio.current) { audio.current.src = url; audio.current.play().catch(() => {}); }
      setMsg(`▶ ${ps.find((p) => p.id === r.headers.get('x-tts-provider'))?.label || r.headers.get('x-tts-provider')} · ${decodeURIComponent(r.headers.get('x-tts-model') || '')}`);
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };

  return (
    <div className="card" id="tpf-voice">
      <h2>🎙 AI 목소리</h2>
      <p className="mute" style={{ marginTop: -6 }}>렌더할 때 쓸 TTS. 기본 제공자가 실패하면 예비 제공자로 넘어갑니다(영상 한 편은 같은 목소리로). 키는 [연결·키] &gt; AI 목소리에서 넣습니다.</p>

      <div className="vp-grid">
        {ps.map((p) => (
          <label key={p.id} className={`vp-card ${provider === p.id ? 'on' : ''}`}>
            <input type="radio" name="tts" checked={provider === p.id} onChange={() => setV({ ...v, tts_provider: p.id, tts_fallback: fallback.filter((x) => x !== p.id) })} />
            <div>
              <b>{p.label}</b> <span className={`tag ${p.ready ? 'approved' : 'rejected'}`}>{p.ready ? '키 있음' : '키 없음'}</span>
              <div className="mute" style={{ fontSize: 12 }}>{p.note}</div>
            </div>
          </label>
        ))}
      </div>

      <div className="slot">
        <b>예비 제공자 (순서대로)</b>
        <div className="chips">
          {ps.filter((p) => p.id !== provider).map((p) => {
            const i = fallback.indexOf(p.id);
            return (
              <label key={p.id}>
                <input type="checkbox" checked={i >= 0} onChange={(e) => set('tts_fallback', e.target.checked ? [...fallback, p.id] : fallback.filter((x) => x !== p.id))} />
                {i >= 0 ? `${i + 1}. ` : ''}{p.label}{!p.ready && ' (키 없음)'}
              </label>
            );
          })}
        </div>
        <span />
      </div>
      <div className="slot"><b>말 속도</b><input type="number" step="0.05" min={0.5} max={2} value={v.tts_speed ?? 1} onChange={(e) => set('tts_speed', Number(e.target.value))} /><span className="mute">1.0 = 기본 (모든 제공자 공통)</span></div>

      {[provider, ...fallback.filter((x) => x !== provider)].map((pid, i) => (
        <div key={pid}>
          <h3>{i === 0 ? '기본' : `예비 ${i}`} · {ps.find((p) => p.id === pid)?.label || pid} <span className="mute" style={{ fontWeight: 400, fontSize: 12 }}>모델 · 목소리를 목록에서 고르고 [▶]로 들어 본 뒤 저장</span></h3>
          {pid === 'fish' && v.voice_id !== ANCHOR_VOICE.voice_id && <button type="button" style={{ marginBottom: 8 }} onClick={() => { const { voice_id, fish_voice_name, tts_model } = ANCHOR_VOICE; setV({ ...v, voice_id, fish_voice_name, tts_model }); setMsg('여자 앵커 (S3 Pro) 를 골랐습니다. [저장]을 눌러야 숏폼에 적용됩니다.'); }}>여자 앵커 (S3 Pro) 쓰기</button>}
          <VoicePicker provider={pid} v={v} onChange={(p) => setV({ ...v, ...p })} />
          {pid === 'elevenlabs' && (
            <div className="slot"><b>안정성 · 유사도 · 스타일</b>
              <div className="row" style={{ gap: 6 }}>
                {([['eleven_stability', 0.5], ['eleven_similarity', 0.75], ['eleven_style', 0]] as const).map(([k, d]) => (
                  <input key={k} type="number" step="0.05" min={0} max={1} style={{ width: 80 }} value={v[k] ?? d} onChange={(e) => set(k, Number(e.target.value))} />
                ))}
              </div>
              <span className="mute">0~1 · 뉴스 톤은 안정성 0.6~0.7, 스타일 0 권장</span>
            </div>
          )}
        </div>
      ))}

      <h3>미리 듣기</h3>
      <div className="slot"><b>문장</b><input value={text} onChange={(e) => setText(e.target.value)} /><span /></div>
      <div className="row">
        <button disabled={!!busy} onClick={() => preview()}>{busy === 'chain' ? '만드는 중…' : '▶ 지금 설정으로 듣기 (예비 포함)'}</button>
        {ps.map((p) => <button key={p.id} disabled={!!busy || !p.ready} onClick={() => preview(p.id)}>{busy === p.id ? '…' : `▶ ${p.label}`}</button>)}
        <button className="pri" onClick={onSave}>저장</button>
      </div>
      {msg && <p className={msg.startsWith('⚠') ? 'bad' : 'mute'} style={{ margin: '8px 0 0' }}>{msg}</p>}
      <audio ref={audio} controls style={{ width: '100%', marginTop: 8 }} />
      <p className="mute" style={{ marginBottom: 0 }}>미리 듣기는 저장하지 않은 값으로도 됩니다. 마음에 들면 [저장]을 눌러야 렌더에 적용됩니다.</p>
      <style>{`
        #tpf-voice .vp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin:8px 0 12px}
        #tpf-voice .vp-card{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:10px;cursor:pointer}
        #tpf-voice .vp-card.on{border-color:var(--pri);background:#eef2ff}
        #tpf-voice h3{font-size:14px;margin:14px 0 4px}
        ${VOICE_PICKER_CSS}
      `}</style>
    </div>
  );
}
