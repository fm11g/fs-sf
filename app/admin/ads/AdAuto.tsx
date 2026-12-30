'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { clipSec, FLOW_USD } from '@/worker/video/ad-flow';
import { safeLayout, sceneSec, unsafeParts, type AdRef, type AdSpec } from '@/worker/video/ad-core';
import MediaPicker, { uploadMedia } from './MediaPicker';

/** 전부 자동 만들기 — 대본 · 참고 사진 → AI 영상 → 음성 → 완성 → 5버전 */
export default function AdAuto({ id, ad, spec, work, ready, res, edit, before, onStart, goScript, setAuto }: { id: string; ad: any; spec: AdSpec; work: boolean; ready: { fish: boolean; gemini: boolean }; res: string; edit: (f: (s: AdSpec) => void) => void; before: () => Promise<void>; onStart: () => void; goScript: () => void; setAuto: (v: boolean) => void }) {
  const last = ad.auto || {};
  const [script, setScript] = useState<'ref' | 'brief' | 'keep'>(last.state === 'held' ? 'keep' : ad.ref_script?.text ? 'ref' : 'keep');
  const [brief, setBrief] = useState<string>(last.brief || '');
  const [video, setVideo] = useState<'all' | 'empty' | 'off'>(last.video || 'all');
  const [hook, setHook] = useState<boolean>(last.hook ?? true);
  const [safe, setSafe] = useState(unsafeParts(spec).length > 0);
  const [lib, setLib] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const five = !!ad.auto_variants && !ad.parent_id;
  const media = spec.scenes.filter((s) => s.type === 'media' && (video === 'all' || !s.media?.url)), rate = FLOW_USD[res] || 0.07;
  const sec = video === 'off' ? 0 : media.reduce((n, s) => n + clipSec(s), 0), hsec = five && hook && video !== 'off' ? 5 * 6 : 0, usd = (sec + hsec) * rate;
  const add = (r: AdRef[]) => edit((s) => { s.refs = [...s.refs, ...r].slice(0, 8); });
  const upload = async (fs: FileList) => {
    setBusy(true); setMsg('');
    try { const out: AdRef[] = []; for (const f of [...fs].slice(0, 8)) { if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) throw new Error(`${f.name}: JPG · PNG · WEBP 사진만 됩니다`); const m = await uploadMedia(f); out.push({ url: m.url, name: m.name || f.name, role: 'start' }); } add(out); }
    catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy(false);
  };
  const start = async () => {
    const made = [video !== 'off' && media.length ? `AI 영상 ${media.length}개` : '', `음성 약 ${spec.scenes.length}개`, '영상 1편', five ? '타겟별 버전 5편' : ''].filter(Boolean).join(', ');
    if (!confirm(`${made}을 자동으로 만듭니다.${usd ? `\nAI 영상 예상 비용은 약 $${usd.toFixed(2)}이고, AI 글쓰기와 음성 비용은 따로 듭니다.` : ''}\n\n시작할까요?`)) return;
    setBusy(true); setMsg('');
    try { if (safe) edit((s) => { s.layout = safeLayout(s); }); await before(); await api('/api/ads/auto', { id, start: { script, video, hook: hook && video !== 'off', brief } }); onStart(); }
    catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy(false);
  };
  const R = (v: string, on: () => void, checked: boolean, t: string, d?: string, dis = false) => <label key={v} className="row" style={{ alignItems: 'flex-start', opacity: dis ? 0.5 : 1 }}><input type="radio" checked={checked} disabled={dis} onChange={on} style={{ marginTop: 4 }} /><span>{t}{d && <><br /><span className="mute">{d}</span></>}</span></label>;
  return (
    <fieldset className="card ad-form" disabled={!work || busy || ['queued', 'rendering'].includes(ad.status)}>
      <h2>전부 자동으로 만들기</h2>
      <p className="mute" style={{ margin: 0 }}>대본, 장면 영상, 음성, 완성본, 타겟별 5버전까지 이어서 만듭니다. 창을 닫아도 계속됩니다.</p>
      {last.state === 'held' && ad.error && <p className="warnline" style={{ margin: 0 }}>{ad.error}</p>}
      <b>1. 대본</b>
      {R('keep', () => setScript('keep'), script === 'keep', '지금 대본 그대로')}
      {R('ref', () => setScript('ref'), script === 'ref', '참고 영상의 흐름으로 AI 가 새로 쓰기', ad.ref_script?.text ? `참고: ${ad.ref_script.name || '추출한 대본'}` : '먼저 [대본] 탭에서 참고 영상을 올려 주세요', !ad.ref_script?.text)}
      {!ad.ref_script?.text && <div><button type="button" onClick={goScript}>참고 영상 올리러 가기</button></div>}
      {R('brief', () => setScript('brief'), script === 'brief', '설명만 적고 AI 가 새로 쓰기')}
      {script !== 'keep' && <label className="af"><span>이번 광고 설명{script === 'ref' ? ' (선택)' : ''}. 여기 적은 숫자와 일정은 사실로 씁니다</span><textarea id="auto-brief" style={{ minHeight: 80 }} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="예: 설비를 바꾸려는 금속가공 대표에게 2027년 정책자금 상담을 알리는 광고" /></label>}
      <b>2. 참고 사진 (최대 8장, 선택)</b>
      <p className="mute" style={{ margin: 0 }}>올린 순서대로 어울리는 장면에 배정해 사진이 움직이는 영상으로 만듭니다. 유명인이나 알아볼 수 있는 실제 인물 사진은 AI 가 거절할 수 있습니다.</p>
      <div className="row">
        <label className="ad-file" style={{ position: 'relative', overflow: 'hidden', cursor: 'pointer' }}>사진 올리기<input id="ref-img" type="file" multiple accept="image/png,image/jpeg,image/webp" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ''; }} /></label>
        <button type="button" onClick={() => setLib(!lib)}>{lib ? '보관함 닫기' : '보관함에서 고르기'}</button>
      </div>
      {lib && <MediaPicker kinds={['image']} mayWork={false} onPick={(x) => add([{ url: x.url, name: x.name || '', role: 'start' }])} />}
      {spec.refs.length > 0 && <div className="ad-refs">{spec.refs.map((r, i) => <div key={r.url + i}>
        <img src={r.url} alt={r.name || `참고 사진 ${i + 1}`} /><b>{i + 1}</b>
        <select aria-label={`${i + 1}번 사진 쓰는 방법`} value={r.role} onChange={(e) => edit((s) => { s.refs[i].role = e.target.value as any; })}><option value="start">사진 그대로 움직이기</option><option value="style">분위기만 참고</option></select>
        <div className="row"><button type="button" disabled={!i} onClick={() => edit((s) => { [s.refs[i - 1], s.refs[i]] = [s.refs[i], s.refs[i - 1]]; })}>앞으로</button><button type="button" onClick={() => edit((s) => { s.refs.splice(i, 1); })}>빼기</button></div>
      </div>)}</div>}
      <b>3. 장면 영상 (Flow 엔진)</b>
      {R('all', () => setVideo('all'), video === 'all', '사진 · 영상 장면을 모두 새로 만들기')}
      {R('empty', () => setVideo('empty'), video === 'empty', '비어 있는 장면만 만들기')}
      {R('off', () => setVideo('off'), video === 'off', '만들지 않고 지금 자료 쓰기')}
      {!ready.gemini && video !== 'off' && <p className="over" style={{ margin: 0 }}>AI 영상에는 Gemini 키가 필요합니다. <Link href="/admin/keys">연결 · 키</Link>에서 GEMINI_API_KEY 를 넣어 주세요 (결제 등록 필요).</p>}
      {!ready.fish && <p className="over" style={{ margin: 0 }}>음성에는 Fish Audio 키가 필요합니다. <Link href="/admin/keys">연결 · 키</Link></p>}
      <b>4. 마무리</b>
      {!ad.parent_id && <label className="row"><input type="checkbox" checked={five} onChange={(e) => setAuto(e.target.checked)} /> 완성되면 세부 타겟별 5버전 만들기</label>}
      {five && video !== 'off' && <label className="row"><input type="checkbox" checked={hook} onChange={(e) => setHook(e.target.checked)} /> 버전마다 첫 장면 영상도 타겟에 맞게 새로 만들기</label>}
      <label className="row"><input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} /> 유튜브 · 인스타 광고 안전 배치 적용</label>
      <button type="button" id="auto-go" className="acc" disabled={!ready.fish || (video !== 'off' && !ready.gemini)} onClick={start}>전부 자동으로 만들기</button>
      <p className="mute" style={{ margin: 0 }}>{usd > 0 ? `AI 영상 약 ${sec + hsec}초, 예상 비용 약 $${usd.toFixed(2)} (${res}). ` : ''}대본이 새로 써지면 장면 수와 비용이 조금 달라질 수 있습니다.</p>
      {msg && <p className="over" role="status" style={{ margin: 0, whiteSpace: 'pre-line' }}>{msg}</p>}
      <style>{`#ad-ed .ad-refs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}#ad-ed .ad-refs>div{position:relative;display:grid;gap:6px;border:1px solid var(--line);border-radius:10px;padding:6px;min-width:0}#ad-ed .ad-refs img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px}#ad-ed .ad-refs b{position:absolute;left:12px;top:12px;background:#000a;color:#fff;border-radius:6px;padding:0 8px}#ad-ed .ad-refs select{width:100%;min-width:0}`}</style>
    </fieldset>
  );
}

/** 장면 하나: 사진을 움직이거나 새 영상 만들기 */
export function SceneFlow({ id, spec, index, work, gemini, res, edit, before }: { id: string; spec: AdSpec; index: number; work: boolean; gemini: boolean; res: string; edit: (f: (s: AdSpec) => void) => void; before: () => Promise<void> }) {
  const s = spec.scenes[index], f = s.flow, [lib, setLib] = useState(false), [msg, setMsg] = useState(''), [busy, setBusy] = useState(''), [open, setOpen] = useState(f?.status === 'queued' || f?.status === 'failed');
  const set = (p: any) => edit((x) => { const t = x.scenes[index]; t.flow = { status: 'done', visual: '', image: '', role: 'start', ...(t.flow || {}), ...p }; });
  const go = async () => {
    if (!confirm(`이 장면 영상을 만듭니다. 약 ${clipSec(s)}초, 예상 비용 약 $${(clipSec(s) * (FLOW_USD[res] || 0.07)).toFixed(2)}입니다. 계속할까요?`)) return;
    setBusy(s.id); setMsg('');
    try { await before(); const r = await api('/api/ads/auto', { id, clip: s.id }); edit((x) => { const t = x.scenes.find((y) => y.id === s.id); if (t) { t.type = 'media'; t.media = r.media; if (t.flow) t.flow.status = 'done'; } }); setMsg('영상을 만들어 이 장면에 넣었습니다. 보관함에도 있습니다.'); }
    catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  const cur = s.media?.kind === 'image' ? s.media.url : '';
  return (
    <details className="ad-form" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} style={{ display: 'block', borderTop: '1px solid var(--line)', paddingTop: 10 }}>
      <summary><b>AI 영상으로 만들기 (Flow)</b>{f?.status === 'queued' ? ' · 영상 만들 때 자동 생성' : ''}</summary>
      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        <div className="row">{f?.image ? <img src={f.image} alt="참고 사진" style={{ height: 64, borderRadius: 6 }} /> : <span className="mute">참고 사진 없이 새 장면을 만듭니다</span>}
          {cur && f?.image !== cur && <button type="button" onClick={() => set({ image: cur })}>지금 사진을 움직이기</button>}
          <button type="button" onClick={() => setLib(!lib)}>참고 사진 고르기</button>{f?.image && <button type="button" onClick={() => set({ image: '' })}>사진 빼기</button>}</div>
        {lib && <MediaPicker kinds={['image']} mayWork={work} onPick={(x) => { set({ image: x.url }); setLib(false); }} />}
        {f?.image && <label className="af"><span>사진 쓰는 방법</span><select value={f.role || 'start'} onChange={(e) => set({ role: e.target.value })}><option value="start">사진 그대로 움직이기</option><option value="style">분위기만 참고해 새로 만들기</option></select></label>}
        <label className="af"><span>어떤 장면인지 (영어가 더 정확합니다. 비우면 대사로 만듦)</span><textarea style={{ minHeight: 70 }} value={f?.visual || ''} onChange={(e) => set({ visual: e.target.value })} placeholder="A factory owner checks a CNC machine as sparks fade in the background, morning light" /></label>
        <div className="row"><button type="button" className="pri" disabled={!!busy || !gemini} onClick={go}>{busy ? '만드는 중… (1~4분)' : '지금 만들기'}</button><label className="row"><input type="checkbox" checked={f?.status === 'queued'} onChange={(e) => set({ status: e.target.checked ? 'queued' : 'done' })} /> [영상 만들기]를 누를 때 같이 만들기</label></div>
        {!gemini && <p className="mute" style={{ margin: 0 }}><Link href="/admin/keys">연결 · 키</Link>에 GEMINI_API_KEY 가 필요합니다</p>}
        {f?.status === 'failed' && f.error && <p className="over" style={{ margin: 0 }}>지난번 실패: {f.error}</p>}
        {msg && <p className={msg.startsWith('⚠') ? 'over' : 'mute'} role="status" style={{ margin: 0 }}>{msg}</p>}
      </div>
    </details>
  );
}
