'use client';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { sbBrowser } from '@/lib/supabase/client';
import { checkVersion } from '@/lib/ad-psych';
import { applyScript, speechSec, type AdSpec } from '@/worker/video/ad-core';
import MediaPicker from './MediaPicker';

const MAX_MIN = 5;
/** 영상 · 음성 파일 → 16kHz 모노 WAV (브라우저에서 소리만 꺼내므로 원본 영상은 올리지 않음) */
async function toWav(buf: ArrayBuffer): Promise<{ blob: Blob; sec: number }> {
  const src = await new OfflineAudioContext(1, 16000, 16000).decodeAudioData(buf).catch(() => { throw new Error('이 파일에서 소리를 읽지 못했습니다. MP4(H.264) 또는 MP3 로 바꿔 올려 주세요'); });
  if (src.duration > MAX_MIN * 60) throw new Error(`${MAX_MIN}분 이하 영상만 됩니다 (지금 ${Math.round(src.duration / 60)}분)`);
  const c = new OfflineAudioContext(1, Math.ceil(src.duration * 16000), 16000), n = c.createBufferSource();
  n.buffer = src; n.connect(c.destination); n.start();
  const d = (await c.startRendering()).getChannelData(0), out = new DataView(new ArrayBuffer(44 + d.length * 2));
  const w = (o: number, s: string) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  let peak = 0;
  w(0, 'RIFF'); out.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) { const v = Math.max(-1, Math.min(1, d[i])); if (Math.abs(v) > peak) peak = Math.abs(v); out.setInt16(44 + i * 2, v * 32767, true); }
  if (peak < 0.005) throw new Error('소리가 없는 영상입니다');
  return { blob: new Blob([out.buffer], { type: 'audio/wav' }), sec: src.duration };
}

/** 참고 영상 → 대본 추출 → 그대로 넣기 / 우리 광고로 바꿔 쓰기 */
export default function AdScript({ id, spec, refScript, setRef, work, before, onApply }: { id: string; spec: AdSpec; refScript: any; setRef: (r: any) => void; work: boolean; before: () => Promise<void>; onApply: (s: AdSpec, msg: string) => void }) {
  const [text, setText] = useState<string>(refScript?.text || '');
  const saved = useRef<string>(refScript?.text || '');
  const [name, setName] = useState<string>(refScript?.name || '');
  const [lib, setLib] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [flow, setFlow] = useState<string[]>([]);
  const extract = async (get: () => Promise<ArrayBuffer>, nm: string) => {
    setLib(false); setMsg(''); setFlow([]);
    try {
      setBusy('영상에서 소리를 꺼내는 중…');
      const { blob, sec } = await toWav(await get());
      setBusy(`소리 올리는 중… (${Math.round(sec)}초)`);
      const u = await api('/api/ads', { action: 'upload_url', filename: 'ref.wav', size: blob.size });
      const up = await sbBrowser().storage.from('media').uploadToSignedUrl(u.path, u.token, blob, { contentType: 'audio/wav' });
      if (up.error) throw new Error(`업로드 실패: ${up.error.message}`);
      setBusy('대본을 받아 적는 중…');
      const { ref } = await api('/api/ads/script', { action: 'extract', id, path: u.path, name: nm });
      setText(ref.text); setName(nm); setRef(ref); setMsg('대본을 추출했습니다. 숫자와 고유명사는 잘못 들릴 수 있으니 확인해 주세요.');
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), sec = lines.reduce((n, l) => n + speechSec(l) + 0.3, 0);
  const warn = text.trim() ? checkVersion([text], spec) : [];
  const asIs = () => {
    if (lines.length > 20 && !confirm('장면은 20개까지입니다. 21번째 줄부터는 빠집니다. 계속할까요?')) return;
    if (warn.length && !confirm(`확인할 점이 있습니다.\n${warn.join('\n')}\n\n우리 광고의 사실과 맞는지 확인하셨나요?`)) return;
    onApply(applyScript(spec, text), `대본 ${Math.min(20, lines.length)}줄을 장면에 넣었습니다. 막대 · 카드 · 일정 화면은 사진 · 영상 장면으로 바뀌었습니다. 되돌리기로 복구할 수 있습니다.`);
  };
  const rewrite = async () => {
    setMsg(''); setBusy('참고 대본의 흐름을 우리 광고로 바꿔 쓰는 중… (1~3분)');
    try {
      await before();
      const r = await api('/api/ads/script', { action: 'rewrite', id, text });
      setFlow(r.flow || []);
      onApply(r.spec, r.checks.length ? `⚠ 바꿔 쓴 대본을 넣었습니다. 확인할 점: ${r.checks.join(' / ')}` : '바꿔 쓴 대본을 장면에 넣었습니다. 되돌리기로 복구할 수 있습니다.');
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  return (
    <fieldset className="card ad-form" disabled={!work || !!busy}>
      <h2>참고 영상에서 대본 가져오기</h2>
      <p className="mute" style={{ margin: 0 }}>영상이나 음성 파일을 올리면 말한 내용을 받아 적습니다. {MAX_MIN}분 이하. 참고 영상은 저장하지 않습니다.</p>
      <div className="row">
        <label className="ad-file" style={{ position: 'relative', overflow: 'hidden', cursor: 'pointer' }}>참고 영상 올리기<input id="ref-file" type="file" accept="video/*,audio/*,.mp4,.mov,.mp3,.m4a,.wav" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) extract(() => f.arrayBuffer(), f.name); }} /></label>
        <button type="button" onClick={() => setLib(!lib)}>{lib ? '보관함 닫기' : '보관함에서 고르기'}</button>
      </div>
      {lib && <MediaPicker kinds={['video', 'audio']} mayWork={false} onPick={(x) => extract(() => fetch(x.url).then((r) => { if (!r.ok) throw new Error('파일을 읽지 못했습니다'); return r.arrayBuffer(); }), x.name || '보관함 영상')} />}
      {busy && <p className="warnline" role="status" style={{ margin: 0 }}>{busy}</p>}
      {msg && <p className={msg.startsWith('⚠') ? 'over' : 'mute'} role="status" style={{ margin: 0, whiteSpace: 'pre-line' }}>{msg}</p>}
      <label className="af"><span>대본 (한 줄이 장면 하나){name ? ` · ${name}` : ''}</span><textarea id="ref-text" style={{ minHeight: 220 }} value={text} onChange={(e) => { setText(e.target.value); setRef({ ...(refScript || {}), text: e.target.value }); }} onBlur={() => { if (text !== saved.current) { saved.current = text; api('/api/ads/script', { action: 'save', id, text }).catch((x) => setMsg(`⚠ ${x.message}`)); } }} placeholder="여기에 대본을 직접 붙여 넣어도 됩니다" /></label>
      {lines.length > 0 && <p className="mute" style={{ margin: 0 }}>{lines.length}줄 · 읽는 시간 약 {Math.round(sec)}초</p>}
      {warn.length > 0 && <p className="warnline" style={{ margin: 0, whiteSpace: 'pre-line' }}>우리 광고와 다른 내용이 있습니다{'\n'}{warn.join('\n')}</p>}
      <div className="row">
        <button type="button" className="pri" disabled={!lines.length} onClick={rewrite}>우리 광고로 바꿔 쓰기</button>
        <button type="button" disabled={!lines.length} onClick={asIs}>그대로 장면에 넣기</button>
      </div>
      <p className="mute" style={{ margin: 0 }}>바꿔 쓰기는 설득 순서만 가져오고 숫자와 일정은 지금 광고의 것만 씁니다. 다른 회사 광고 문장을 그대로 쓰면 저작권 문제가 될 수 있습니다.</p>
      {flow.length > 0 && <details open><summary>참고 영상의 설득 순서</summary><ol>{flow.map((f, i) => <li key={i}>{f}</li>)}</ol></details>}
    </fieldset>
  );
}
