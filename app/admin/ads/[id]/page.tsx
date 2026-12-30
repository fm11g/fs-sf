'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { can } from '@/lib/perms';
import { fontHrefs, VIDEO_FONTS } from '@/lib/fonts';
import { psychName } from '@/lib/ad-psych';
import { AD_TYPES, adSec, clone, needsVoice, sayOf, newSceneId, sceneSec, voiceFp, safeLayout, type AdMedia, type AdPart, type AdRow, type AdScene, type AdSpec } from '@/worker/video/ad-core';
import { useMe } from '../../MeContext';
import VoicePicker, { VOICE_PICKER_CSS } from '../../settings/VoicePicker';
import MediaPicker, { type MediaItem } from '../MediaPicker';
import AdScript from '../AdScript';
import AdExport from '../AdExport';
import AdLayout from '../AdLayout';
import AdLogo from '../AdLogo';
import AdAuto, { SceneFlow } from '../AdAuto';

const AdPreview = dynamic(() => import('../AdPreview'), { ssr: false, loading: () => <p className="mute">미리보기 준비 중…</p> });
const STATUS: Record<string, [string, string]> = { draft: ['편집 중', 'pending'], queued: ['렌더 대기', 'running'], rendering: ['만드는 중', 'running'], done: ['완성', 'approved'], failed: ['실패', 'failed'] };
const live = (s?: string) => s === 'queued' || s === 'rendering';
const TABS = [['auto', '자동 제작'], ['script', '대본'], ['scene', '장면'], ['text', '문구'], ['layout', '글자 · 위치'], ['voice', '목소리'], ['look', '로고 · 폰트 · 배경'], ['five', '완성 · 5버전'], ['send', '광고 보내기']] as const;
const COLS: Record<string, [keyof AdRow, string][]> = { bars: [['a', '항목'], ['b', '표시 글자'], ['n', '막대 값']], cards: [['a', '제목'], ['b', '내용']], dates: [['a', '구분'], ['b', '월'], ['c', '날짜'], ['d', '설명']] };
const THEMES: [string, Partial<AdSpec['bg']>, string, string, string[], [string, string], string][] = [
  ['네이비', { c1: '#0a2466', c2: '#06153c', c3: '#1c55c8' }, '#27a9ff', '#ffffff', ['#27f0ff', '#ffee1f', '#ffee1f'], ['#123fd0', '#17a5f5'], '#e5162d'],
  ['딥그린', { c1: '#0c4a3a', c2: '#052a22', c3: '#168a63' }, '#5fe0a8', '#ffffff', ['#9dffd0', '#ffffff', '#ffffff'], ['#0b6b4c', '#1fae7a'], '#e8590c'],
  ['와인', { c1: '#5a1030', c2: '#2c0617', c3: '#a3264f' }, '#ff8fae', '#ffffff', ['#ffc2d1', '#ffffff', '#ffffff'], ['#8a1740', '#d33a69'], '#b5123e'],
  ['차콜', { c1: '#25282e', c2: '#0f1013', c3: '#4a505c' }, '#ff7a1a', '#ffffff', ['#ffb27a', '#ffffff', '#ffffff'], ['#2b2f37', '#6a7282'], '#ff5a00'],
  ['화이트', { c1: '#ffffff', c2: '#e3ebf7', c3: '#b9d2ff' }, '#1b5fd9', '#0b1430', ['#1b5fd9', '#0b1430', '#0b1430'], ['#123fd0', '#17a5f5'], '#e5162d'],
];
const dlUrl = (u: string, name: string) => `${u}${u.includes('?') ? '&' : '?'}download=${encodeURIComponent(`${name.replace(/[\\/:*?"<>|#%&]/g, ' ').trim().replace(/\s+/g, '_')}.mp4`)}`;

const L: React.FC<{ t: string; children: React.ReactNode }> = ({ t, children }) => <label className="af"><span>{t}</span>{children}</label>;

export default function AdEditor({ params }: { params: { id: string } }) {
  const me = useMe(), work = can(me, 'ads', 'work');
  const [ad, setAd] = useState<any>(null);
  const [spec, setSpec] = useState<AdSpec | null>(null);
  const [kids, setKids] = useState<any[]>([]);
  const [fish, setFish] = useState(true);
  const [gh, setGh] = useState<any>(null);
  const [readNote, setReadNote] = useState('');
  const [def, setDef] = useState<{ v: AdSpec['voice'] | null; claude: boolean }>({ v: null, claude: false });
  const [flow, setFlow] = useState({ gemini: false, res: '720p' });
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('auto');
  const [cur, setCur] = useState(0);
  const [seek, setSeek] = useState({ scene: 0, n: 0 });
  const [pick, setPick] = useState('');
  const [part, setPart] = useState<AdPart>('panel');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState(true);
  const [hist, setHist] = useState<AdSpec[]>([]);
  const specRef = useRef<AdSpec | null>(null), dirty = useRef(false), timer = useRef<any>(null), made = useRef(new Map<string, NonNullable<AdScene['audio']>>()), voiceRun = useRef(0), lastHist = useRef<{ at: number; el: Element | null }>({ at: 0, el: null }), was = useRef('');

  const load = async (first = false) => {
    try {
      const r = await api(`/api/ads?id=${params.id}`);
      setAd(r.ad); setKids(r.variants); setFish(r.fish); setGh(r.github || null); setDef({ v: r.default_voice, claude: r.claude }); setFlow({ gemini: r.gemini, res: r.flow_res });
      // 처음이거나, 렌더가 막 끝났고 고치는 중이 아니면 서버 값(새 음성 포함)을 받음
      if (first || (!dirty.current && live(was.current) && !live(r.ad.status))) { specRef.current = r.ad.spec; setSpec(r.ad.spec); }
      was.current = r.ad.status;
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
  };
  useEffect(() => { load(true); }, [params.id]);
  const polling = live(ad?.status) || ad?.variants_state === 'running' || kids.some((k) => live(k.status)) || (ad?.status === 'done' && ad?.auto_variants && !ad?.parent_id && ad?.variants_state === 'none' && Date.now() - Date.parse(ad.rendered_at || 0) < 120000);
  useEffect(() => { if (!polling) return; const t = setInterval(() => load(), 5000); return () => clearInterval(t); }, [polling, params.id]);

  const flush = async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !specRef.current) return;
    const s = specRef.current;
    try { await api('/api/ads', { action: 'save', id: params.id, spec: s }); if (specRef.current === s) { dirty.current = false; setSaved(true); } }
    catch (e: any) { setMsg(`⚠ 저장 실패: ${e.message}`); throw e; }
  };
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => { window.removeEventListener('beforeunload', h); flush().catch(() => {}); };
  }, []);
  const put = (s: AdSpec, history = true) => {
    // 같은 칸에 이어서 입력하는 동안은 되돌리기 한 번으로 묶음
    const el = document.activeElement, same = el === lastHist.current.el && (/INPUT|TEXTAREA/.test(el?.tagName || '') || !!el?.hasAttribute('data-part')) && Date.now() - lastHist.current.at < 800;
    if (history && specRef.current && !same) { const p = specRef.current; setHist((h) => [...h.slice(-39), p]); }
    if (history) lastHist.current = { at: Date.now(), el };
    specRef.current = s; dirty.current = true; setSpec(s); setSaved(false);
    clearTimeout(timer.current); timer.current = setTimeout(() => flush().catch(() => {}), 900);
  };
  const edit = (fn: (s: AdSpec) => void) => { if (!work || !specRef.current) return; const s = clone(specRef.current); fn(s); put(s); };
  const undo = () => { const p = hist[hist.length - 1]; if (!p) return; setHist(hist.slice(0, -1)); const n = clone(p); for (const s of n.scenes) { const c = specRef.current?.scenes.find((x) => x.id === s.id); if (c?.audio && s.audio?.fp !== 'upload' && c.audio.fp === voiceFp(s.narration, n.voice)) s.audio = c.audio; } lastHist.current = { at: 0, el: null }; put(n, false); setCur((c) => Math.min(c, p.scenes.length - 1)); };
  const go = (i: number) => { setCur(i); setPick(''); setSeek((s) => ({ scene: i, n: s.n + 1 })); };
  const run = async (key: string, fn: () => Promise<any>) => { setBusy(key); setMsg(''); try { await fn(); } catch (e: any) { setMsg(`⚠ ${e.message}`); } setBusy(''); };

  const [making, setMaking] = useState('');
  const [note, setNote] = useState({ id: '', t: '' });
  const tried = useRef(new Map<string, string>());
  /** 대사에 맞는 화면을 AI 가 구성. 도중에 대사를 고치면 결과를 버리고 새 대사로 다시 */
  const compose = async (id: string, again = false) => {
    const nar = specRef.current?.scenes.find((x) => x.id === id)?.narration || '';
    tried.current.set(id, nar); setMaking(id); setNote({ id, t: '' });
    try {
      await flush();
      const r = await api('/api/ads/auto', { id: params.id, compose: id, narration: nar, again }), now = specRef.current!.scenes.find((x) => x.id === id);
      if (now && now.narration === nar) {
        lastHist.current = { at: 0, el: null };
        edit((s) => { const x = s.scenes.find((y) => y.id === id)!; Object.assign(x, r.patch, { auto: x.auto, made: nar }); });
        setNote({ id, t: `${AD_TYPES.find((x) => x[0] === r.patch.type)![1]} 화면으로 구성했습니다. ${r.why}${r.patch.flow ? ' 맞는 자료가 없어 AI 영상으로 예약했습니다. 아래 [지금 만들기]나 위의 [영상 만들기]를 누르면 만들어지고 비용이 듭니다.' : ''}` });
        setSeek((k) => (specRef.current!.scenes[k.scene]?.id === id ? { ...k, n: k.n + 1 } : k));
      }
    } catch (e: any) { setNote({ id, t: `⚠ ${e.message}` }); }
    setMaking('');
  };
  // 자동 맞춤 장면: 대사 입력이 2초 멈추면 구성 (같은 대사로는 한 번만)
  const next = work && ad && !live(ad.status) && !making ? spec?.scenes.find((s) => s.auto && s.narration.replace(/\s/g, '').length >= 8 && s.narration !== s.made && tried.current.get(s.id) !== s.narration) : undefined;
  useEffect(() => { if (!next) return; const t = setTimeout(() => compose(next.id), 2000); return () => clearTimeout(t); }, [next?.id, next?.narration]);

  if (!spec || !ad) return <p className={msg ? 'over' : 'mute'}>{msg || '불러오는 중…'}</p>;
  const sc = spec.scenes[Math.min(cur, spec.scenes.length - 1)], ci = spec.scenes.indexOf(sc);
  const S = (p: Partial<AdScene>) => edit((s) => { Object.assign(s.scenes[ci], p); });
  const stale = spec.scenes.filter((s) => needsVoice(s, spec.voice));
  const own = spec.scenes.filter((s) => s.audio?.fp === 'upload' && s.narration.trim());
  /** 음성이 있지만 지금 고른 목소리 · 대사와 다른 장면 */
  const old = stale.filter((s) => s.audio?.url);
  const sameVoice = (d: AdSpec['voice']) => (['voice_id', 'tts_model', 'read'] as const).every((k) => (d[k] || '') === (spec.voice[k] || '')) && (d.tts_speed || 1) === (spec.voice.tts_speed || 1);
  const isVer = !!ad.parent_id;

  /** Claude 읽기 대본이 없는 장면만 한 번에 받아 둠 */
  const readUp = async (ids: string[], again = false) => {
    const p = specRef.current!, need = p.scenes.filter((s) => p.voice.read && ids.includes(s.id) && s.narration.trim() && (again || !sayOf(s, p.voice)));
    if (!need.length) return;
    const r = await api('/api/ads/auto', { id: params.id, step: 'read', items: need.map((s) => ({ id: s.id, text: s.narration })) });
    const x = clone(specRef.current!);
    for (const s of need) { const t = x.scenes.find((y) => y.id === s.id); if (t && t.narration === s.narration && r.says?.[s.id]?.t) { if (again && t.say?.t !== r.says[s.id].t && t.audio?.fp !== 'upload') t.audio = null; t.say = { src: s.narration, t: r.says[s.id].t }; } }
    put(x, false); setReadNote(r.note || '');
  };
  /** 장면 음성 하나. 같은 대사 · 목소리로 이미 만든 것은 다시 쓰고, 만드는 사이 목소리나 대사가 바뀌면 버림 */
  const voiceOne = async (id: string, again = false) => {
    await readUp([id]);
    const s = specRef.current!.scenes.find((x) => x.id === id), voice = specRef.current!.voice;
    if (!s) return;
    const fp = voiceFp(s.narration, voice), text = sayOf(s, voice) || s.narration, key = `${id}|${fp}|${text}`;
    let a = again ? undefined : made.current.get(key);
    if (!a) {
      const r = await api('/api/ads', { action: 'tts', id: params.id, scene: id, text, voice });
      const duration = await new Promise<number>((ok, no) => { const x = new Audio(); x.preload = 'metadata'; x.onloadedmetadata = () => ok(x.duration); x.onerror = () => no(new Error('음성 파일을 읽지 못했습니다')); x.src = r.url; });
      a = { url: r.url, duration: Number(duration.toFixed(3)), fp }; made.current.set(key, a);
    }
    // 음성은 되돌리기 기록에 넣지 않음 (되돌려도 이미 만든 음성은 유지)
    const x = clone(specRef.current!), t = x.scenes.find((y) => y.id === id);
    if (t && voiceFp(t.narration, x.voice) === fp && (sayOf(t, x.voice) || t.narration) === text) { t.audio = a; put(x, false); }
  };
  /** 지금 고른 목소리로 모든 장면을 바꿈. 도중에 다른 목소리를 고르면 앞의 작업은 멈춤 */
  const voiceAll = async () => {
    const n = ++voiceRun.current, name = specRef.current!.voice.fish_voice_name || '고른 목소리', ids = specRef.current!.scenes.filter((s) => needsVoice(s, specRef.current!.voice)).map((s) => s.id), all = ids.length;
    if (!all) { setBusy((b) => (b === 'tts' ? '' : b)); return; }
    let ok = 0; const say = () => setMsg(`"${name}" 목소리로 바꾸는 중 ${ok}/${all}`);
    setBusy('tts'); say();
    try {
      await flush();
      if (specRef.current!.voice.read) { setMsg('Claude 가 읽기 대본을 쓰는 중'); await readUp(ids); if (n !== voiceRun.current) return; say(); }
      await Promise.all([0, 1].map(async () => { while (ids.length && n === voiceRun.current) { const id = ids.shift()!; await voiceOne(id); if (n === voiceRun.current) { ok++; say(); } } }));
      if (n !== voiceRun.current) return;
      await flush();
      setMsg(`"${name}" 목소리를 ${all}개 장면에 적용했습니다. 왼쪽에서 들어 보세요.${ad.status === 'done' ? ' 완성 영상에는 [영상 만들기]를 다시 눌러야 들어갑니다.' : ''}`);
    } catch (e: any) { if (n !== voiceRun.current) return; ids.length = 0; voiceRun.current++; setMsg(`⚠ 목소리를 다 바꾸지 못했습니다 (${ok}/${all}): ${e.message}`); }
    setBusy('');
  };
  const pickVoice = (p: any) => { const v = specRef.current!.voice; if (Object.keys(p).some((k) => (v as any)[k] !== p[k])) edit((s) => { s.voice = { ...s.voice, ...p }; }); if (fish) voiceAll(); else setMsg('⚠ Fish Audio 키가 없어 음성을 만들지 못합니다. [연결 · 키]에서 넣어 주세요'); };
  const render = () => run('render', async () => { await flush(); await api('/api/ads', { action: 'render', id: params.id }); setTab('five'); await load(); });
  const five = () => run('five', async () => {
    if (kids.length && !confirm('새로운 5가지 버전을 추가로 만듭니다. AI · 음성 · 렌더 비용이 다시 듭니다. 계속할까요?')) return;
    setAd({ ...ad, variants_state: 'running' });
    try { const r = await api('/api/ads/variants', { id: params.id }); setMsg(`${r.made}가지 버전을 썼습니다.${r.held ? ` ${r.held}개는 확인할 점이 있어 렌더를 멈춰 두었습니다.` : ''}${r.failed?.length ? ` 렌더 요청 실패: ${r.failed[0]}` : ''}`); } finally { await load(); }
  });
  const choose = (x: MediaItem) => {
    const m = { url: x.url, kind: x.kind as 'image' | 'video', name: x.name || '', duration: x.duration ? Number(x.duration) : null };
    if (pick === 'scene') S({ media: m });
    if (pick === 'bg') edit((s) => { s.bg.media = m; s.bg.type = 'media'; });
    if (pick === 'bgm') edit((s) => { s.bgm.url = x.url; s.bgm.name = x.name || '음악'; });
    if (pick === 'voice') { if (!x.duration) { setMsg('⚠ 길이를 읽을 수 없는 음성입니다. mp3 로 다시 올려 주세요'); return; } S({ audio: { url: x.url, duration: Number(x.duration), fp: 'upload' } }); }
    setPick('');
  };
  const pickBox = (k: string, kinds: MediaItem['kind'][], label: string) => <><button type="button" onClick={() => setPick(pick === k ? '' : k)} disabled={!work}>{pick === k ? '보관함 닫기' : label}</button>{pick === k && <MediaPicker kinds={kinds} mayWork={work} current={k === 'scene' ? sc.media?.url : k === 'bg' ? spec.bg.media?.url : spec.bgm.url} onPick={choose} />}</>;
  /** 영상 · 사진에서 보이는 부분 · 확대 */
  const frame = (m: AdMedia | null | undefined, on: (x: Partial<AdMedia>) => void) => m?.url ? <><div className="ad-r">
    <L t={`보이는 부분 좌우 ${m.x ?? 50}%`}><input type="range" min={0} max={100} value={m.x ?? 50} onChange={(e) => on({ x: Number(e.target.value) })} /></L>
    <L t={`보이는 부분 위아래 ${m.y ?? 50}%`}><input type="range" min={0} max={100} value={m.y ?? 50} onChange={(e) => on({ y: Number(e.target.value) })} /></L>
    <L t={`확대 ${Math.round((m.z || 1) * 100)}%`}><input type="range" min={100} max={400} step={5} value={Math.round((m.z || 1) * 100)} onChange={(e) => on({ z: Number(e.target.value) / 100 })} /></L></div>
    <div className="row"><label className="row"><input type="checkbox" checked={m.fit === 'contain'} onChange={(e) => on({ fit: e.target.checked ? 'contain' : 'cover' })} /> 잘리지 않게 전체 보이기</label><button type="button" onClick={() => on({ x: 50, y: 50, z: 1, fit: 'cover' })}>처음대로</button></div></> : null;
  const color = (v: string, on: (x: string) => void) => <input type="color" value={v} disabled={!work} onChange={(e) => on(e.target.value)} />;
  const setType = (t: AdScene['type']) => S({ type: t, auto: false, ...(COLS[t] && !sc.rows?.length ? { rows: [{ a: '항목 1', b: '내용', c: '', d: '', n: 1 }, { a: '항목 2', b: '내용', c: '', d: '', n: 2 }] } : {}), ...(t === 'text' && !sc.body ? { body: '강조할 문구' } : {}) });
  const [stl, stc] = STATUS[ad.status];

  return (
    <div id="ad-ed">
      {fontHrefs().map((h) => <link key={h} rel="stylesheet" href={h} />)}
      <div className="row" style={{ marginBottom: 12 }}>
        <Link href={isVer ? `/admin/ads/${ad.parent_id}` : '/admin/ads'}>← {isVer ? '원본 광고' : '광고 목록'}</Link>
        <input aria-label="광고 이름" defaultValue={ad.name} disabled={!work} style={{ flex: 1, minWidth: 160, fontWeight: 700 }} onBlur={(e) => e.target.value !== ad.name && api('/api/ads', { action: 'save', id: params.id, name: e.target.value }).then(() => setAd({ ...ad, name: e.target.value })).catch((x) => setMsg(`⚠ ${x.message}`))} />
        <span className={`tag ${stc}`}>{stl}{ad.status === 'rendering' ? ` ${ad.progress?.pct || 0}%` : ''}</span>
        <span className="mute">{saved ? '저장됨' : '저장 중…'} · {adSec(spec).toFixed(1)}초</span>
        {work && <><button onClick={undo} disabled={!hist.length}>되돌리기</button>{live(ad.status) ? <button className="danger-btn" onClick={() => run('stop', async () => { await api('/api/ads', { action: 'cancel', id: params.id }); await load(); })}>중지</button> : <button className="acc" disabled={!!busy} onClick={render}>{busy === 'render' ? '요청 중…' : '영상 만들기'}</button>}</>}
      </div>
      {!fish && <div className="card bad">Fish Audio 키가 없어 음성을 만들 수 없습니다. <Link href="/admin/keys">연결 · 키</Link>의 AI 목소리에 Fish Audio API 키를 넣어 주세요.</div>}
      {msg && <p className={msg.startsWith('⚠') ? 'over' : 'warnline'} role="status" style={{ whiteSpace: 'pre-line', margin: '0 0 12px' }}>{msg}</p>}
      <div className="ad-cols">
        <div className="ad-stage"><AdPreview spec={spec} seek={seek} arrange={tab === 'layout' ? { part, setPart, work, move: (k, v) => edit((s) => { s.layout[k] = v; }) } : undefined} />{old.length > 0 && <p className="warnline" style={{ margin: '10px 0 0' }}>{busy === 'tts' ? '음성을 바꾸는 중입니다.' : `${old.length}개 장면은 아직 바꾸기 전 음성으로 들립니다.`}{work && fish && busy !== 'tts' && <> <button type="button" disabled={!!busy} onClick={voiceAll}>새 음성으로 바꾸기</button></>}</p>}</div>
        <div style={{ minWidth: 0 }}>
          <div className="tabs" style={{ overflowX: 'auto' }}>{TABS.map(([k, l]) => <button key={k} style={{ whiteSpace: 'nowrap' }} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setPick(''); }}>{l}{k === 'voice' && stale.length ? ` (${stale.length})` : ''}</button>)}</div>

          {tab === 'auto' && <AdAuto key={ad.auto?.state || ''} id={params.id} ad={ad} spec={spec} work={work} ready={{ fish, gemini: flow.gemini }} res={flow.res} edit={edit} before={flush} goScript={() => setTab('script')} setAuto={(v) => { setAd({ ...ad, auto_variants: v }); api('/api/ads', { action: 'save', id: params.id, auto_variants: v }).catch((x) => setMsg(`⚠ ${x.message}`)); }} onStart={() => { setTab('five'); load(); }} />}
          {tab === 'script' && <AdScript id={params.id} spec={spec} refScript={ad.ref_script} setRef={(r) => setAd((a: any) => ({ ...a, ref_script: r }))} work={work} before={flush} onApply={(s, m) => { put(s); setCur(0); setSeek((x) => ({ scene: 0, n: x.n + 1 })); setMsg(m); setTab('scene'); }} />}
          {tab === 'layout' && <AdLayout spec={spec} work={work} part={part} setPart={setPart} edit={edit} />}
          {tab === 'send' && <AdExport ad={ad} kids={kids} spec={spec} work={work} onSafe={() => { edit((s) => { s.layout = safeLayout(s); }); setTab('layout'); setMsg('안전 배치를 적용했습니다. 확인한 뒤 [영상 만들기]를 다시 눌러 주세요.'); }} />}

          {tab === 'scene' && <>
            <div className="card ad-list">
              {spec.scenes.map((s, i) => <button key={s.id} className={i === ci ? 'pri' : ''} onClick={() => go(i)}><b>{i + 1}</b><span>{s.low || s.head || s.narration || (s.auto ? '새 장면' : '') || AD_TYPES.find((t) => t[0] === s.type)![1]}</span><small>{needsVoice(s, spec.voice) ? '음성 전 · 약 ' : ''}{sceneSec(s).toFixed(1)}초</small></button>)}
              {work && <div className="row">
                <button disabled={!ci} onClick={() => { edit((s) => { [s.scenes[ci - 1], s.scenes[ci]] = [s.scenes[ci], s.scenes[ci - 1]]; }); go(ci - 1); }}>위로</button>
                <button disabled={ci === spec.scenes.length - 1} onClick={() => { edit((s) => { [s.scenes[ci + 1], s.scenes[ci]] = [s.scenes[ci], s.scenes[ci + 1]]; }); go(ci + 1); }}>아래로</button>
                <button disabled={spec.scenes.length >= 20} onClick={() => { edit((s) => { s.scenes.splice(ci + 1, 0, { ...clone(sc), id: newSceneId() }); }); go(ci + 1); }}>복제</button>
                <button disabled={spec.scenes.length >= 20} onClick={() => { edit((s) => { s.scenes.splice(ci + 1, 0, { id: newSceneId(), type: 'media', media: null, narration: '', audio: null, dur: 0, low: '', auto: true, caps: '', c1: '#f6f9fd', c2: '#dbe7f5', head: '', rows: [], stamp: '', src: '', body: '' }); }); go(ci + 1); }}>새 장면</button>
                <button disabled={spec.scenes.length < 2} onClick={() => { edit((s) => { s.scenes.splice(ci, 1); }); go(Math.max(0, ci - 1)); }}>삭제</button>
              </div>}
            </div>
            <fieldset className="card ad-form" disabled={!work}>
              <h2>{ci + 1}번 장면</h2>
              <L t="대사 (Fish Audio 가 읽는 말)"><textarea style={{ minHeight: 80 }} maxLength={300} value={sc.narration} onChange={(e) => S({ narration: e.target.value })} /></L>
              <div className="row">
                <button type="button" disabled={!!busy || !sc.narration.trim() || !fish} onClick={() => run('tts', async () => { await voiceOne(sc.id, true); setMsg('이 장면 음성을 만들었습니다'); })}>{busy === 'tts' ? '만드는 중…' : sc.audio && !needsVoice(sc, spec.voice) ? '음성 다시 만들기' : '이 장면 음성 만들기'}</button>
                {sc.audio?.url && <audio key={sc.audio.url} src={sc.audio.url} controls style={{ height: 36, flex: 1, minWidth: 180 }} />}
                {needsVoice(sc, spec.voice) && sc.audio && <span className="tag review">대사나 목소리가 바뀌어 새 음성이 필요합니다</span>}
                {sc.audio?.fp === 'upload' && <button type="button" onClick={() => S({ audio: null })}>올린 음성 빼기</button>}
              </div>
              <div id="compose" style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 10, background: '#eef2ff' }}>
                <div className="row">
                  <button type="button" className="pri" disabled={!!making || sc.narration.replace(/\s/g, '').length < 5} onClick={() => compose(sc.id)}>{making === sc.id ? '화면 구성하는 중…' : '대사에 맞게 화면 구성'}</button>
                  {sc.made && <button type="button" disabled={!!making} onClick={() => compose(sc.id, true)}>다른 화면으로</button>}
                </div>
                <label className="row"><input type="checkbox" checked={!!sc.auto} onChange={(e) => S({ auto: e.target.checked })} /> 대사를 고치면 화면도 자동으로 맞추기</label>
                <p className={note.id === sc.id && note.t.startsWith('⚠') ? 'over' : 'mute'} role="status" style={{ margin: 0 }}>{(note.id === sc.id && note.t) || 'AI 가 사진 · 영상, 막대, 카드, 일정, 큰 글자 중에서 골라 자막까지 채웁니다. 숫자는 대사에 있는 것만 씁니다.'}</p>
              </div>
              {spec.voice.read && sayOf(sc, spec.voice) && sc.audio?.fp !== 'upload' && <><L t="읽기 대본 (음성에만 쓰고 화면에는 나오지 않음, [pause] 는 쉬기)"><textarea id="say" style={{ minHeight: 70 }} maxLength={600} value={sc.say!.t} onChange={(e) => S({ say: { src: sc.narration, t: e.target.value }, audio: null })} /></L>
                <div className="row"><button type="button" disabled={!!busy} onClick={() => run('read', async () => { await readUp([sc.id], true); setMsg('읽기 대본을 다시 썼습니다. [이 장면 음성 만들기]를 눌러 들어 보세요'); })}>{busy === 'read' ? '쓰는 중…' : 'Claude 로 다시 쓰기'}</button></div></>}
              {pickBox('voice', ['audio'], '직접 녹음한 음성 쓰기')}
              <L t="자막 (한 줄에 하나, / 는 줄바꿈, 앞에 2.5 | 를 붙이면 2.5초부터)"><textarea style={{ minHeight: 80 }} value={sc.caps} onChange={(e) => S({ caps: e.target.value })} /></L>
              <div className="ad-r">
                <L t="화면 종류"><select value={sc.type} onChange={(e) => setType(e.target.value as any)}>{AD_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></L>
                <L t="최소 길이(초), 0이면 음성에 맞춤"><input type="number" min={0} max={30} step={0.5} value={sc.dur || 0} onChange={(e) => S({ dur: Number(e.target.value) || 0 })} /></L>
              </div>
              <L t="하단 자막바 (비우면 숨김)"><input value={sc.low} maxLength={50} onChange={(e) => S({ low: e.target.value })} /></L>
              {sc.type === 'media' ? <><p className="mute" style={{ margin: 0 }}>지금: {sc.media?.name || (sc.media ? '선택한 자료' : '없음')}</p>{pickBox('scene', ['video', 'image'], '보관함에서 영상 · 사진 고르기')}{frame(sc.media, (x) => S({ media: { ...sc.media!, ...x } }))}<SceneFlow key={sc.id} id={params.id} spec={spec} index={ci} work={work} gemini={flow.gemini} res={flow.res} edit={edit} before={flush} /></> : <>
                <div className="ad-r"><L t="배경 위쪽">{color(sc.c1!, (c1) => S({ c1 }))}</L><L t="배경 아래쪽">{color(sc.c2!, (c2) => S({ c2 }))}</L></div>
                <L t="화면 제목"><input value={sc.head} onChange={(e) => S({ head: e.target.value })} /></L>
                {COLS[sc.type] && <>{sc.rows!.map((r, i) => <div key={i} className="ad-r">{COLS[sc.type].map(([k, l]) => <L key={k} t={`${l} ${i + 1}`}><input type={k === 'n' ? 'number' : 'text'} step="any" value={(r as any)[k] ?? ''} onChange={(e) => edit((s) => { (s.scenes[ci].rows![i] as any)[k] = k === 'n' ? Number(e.target.value) || 0 : e.target.value; })} /></L>)}</div>)}
                  <div className="row"><button type="button" disabled={sc.rows!.length >= 3} onClick={() => edit((s) => { s.scenes[ci].rows!.push({ a: '새 항목', b: '내용', c: '', d: '', n: 1 }); })}>항목 추가</button><button type="button" disabled={sc.rows!.length < 2} onClick={() => edit((s) => { s.scenes[ci].rows!.pop(); })}>항목 빼기</button></div></>}
                {sc.type === 'text' && <L t="큰 글자 (한 줄에 하나, 4줄까지)"><textarea style={{ minHeight: 80 }} value={sc.body} onChange={(e) => S({ body: e.target.value })} /></L>}
                {sc.type === 'bars' && <L t="강조 도장"><input value={sc.stamp} onChange={(e) => S({ stamp: e.target.value })} /></L>}
                <L t="출처 · 설명 (하단 자막바를 비웠을 때 보임)"><input value={sc.src} onChange={(e) => S({ src: e.target.value })} /></L>
              </>}
            </fieldset>
          </>}

          {tab === 'text' && <fieldset className="card ad-form" disabled={!work}>
            <h2>제목</h2>
            {spec.title.map((t, i) => <div key={i} className="ad-r"><L t={`${i + 1}번째 줄`}><input value={t.t} maxLength={40} onChange={(e) => edit((s) => { s.title[i].t = e.target.value; })} /></L><L t="색">{color(t.c, (c) => edit((s) => { s.title[i].c = c; }))}</L><L t={`크기 ${t.s}`}><input type="range" min={40} max={170} value={t.s} onChange={(e) => edit((s) => { s.title[i].s = Number(e.target.value); })} /></L></div>)}
            <h2>표시 문구</h2>
            <label className="row"><input id="show-cap" type="checkbox" checked={spec.cap.on} onChange={(e) => edit((s) => { s.cap.on = e.target.checked; })} /> 자막 보이기</label>
            <div className="ad-r"><L t="왼쪽 위 태그 (비우면 숨김)"><input value={spec.tag.t} onChange={(e) => edit((s) => { s.tag.t = e.target.value; })} /></L><L t="태그 색">{color(spec.tag.c, (c) => edit((s) => { s.tag.c = c; }))}</L></div>
            <div className="ad-r"><L t="자막바 라벨 (/ 줄바꿈)"><input value={spec.badge.t} onChange={(e) => edit((s) => { s.badge.t = e.target.value; })} /></L><L t="라벨 색 1">{color(spec.badge.c1, (c) => edit((s) => { s.badge.c1 = c; }))}</L><L t="라벨 색 2">{color(spec.badge.c2, (c) => edit((s) => { s.badge.c2 = c; }))}</L></div>
            <L t={`자막 크기 ${spec.cap.s}`}><input type="range" min={28} max={72} value={spec.cap.s} onChange={(e) => edit((s) => { s.cap.s = Number(e.target.value); })} /></L>
          </fieldset>}

          {tab === 'voice' && <fieldset className="card ad-form" disabled={!work}>
            <h2>Fish Audio 목소리</h2>
            {def.v && <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 10, background: '#eef2ff' }}>
              <span>기본 목소리: <b>{def.v.fish_voice_name || '이름 없음'}</b> ({def.v.tts_model === 's3-pro' ? 'S3 Pro' : def.v.tts_model || 'S2.1 Pro'}). 새 광고는 이 목소리로 시작합니다.</span>
              <div className="row">
                <button type="button" className="pri" disabled={sameVoice(def.v)} onClick={() => pickVoice({ ...def.v, tts_speed: def.v!.tts_speed || 1, read: true })}>{sameVoice(def.v) ? '이 광고에 적용됨' : '이 광고에 적용'}</button>
                <button type="button" disabled={!!busy || !spec.voice.voice_id || sameVoice(def.v)} onClick={() => run('def', async () => { const r = await api('/api/ads', { action: 'voice_default', id: params.id, voice: spec.voice }); setDef({ ...def, v: r.voice }); setMsg(`"${r.voice.fish_voice_name}" 목소리를 기본으로 정했습니다`); })}>지금 목소리를 기본으로</button>
              </div>
            </div>}
            <label className="row"><input id="voice-read" type="checkbox" checked={!!spec.voice.read} onChange={(e) => { edit((s) => { s.voice.read = e.target.checked; }); }} /> Claude 가 읽기 대본을 쓰고 Fish Audio 가 읽기</label>
            <p className="mute" style={{ margin: 0 }}>숫자 읽는 법과 끊어 읽을 곳을 앵커 원고처럼 다듬습니다. 화면 대사는 바뀌지 않고, 장면마다 [장면] 탭에서 고칠 수 있습니다.{!def.claude && <> 지금은 Claude 키가 없어 숫자 읽기만 바꿉니다. <Link href="/admin/keys">연결 · 키</Link></>}</p>
            {readNote && <p className="warnline" style={{ margin: 0 }}>{readNote}</p>}
            <VoicePicker provider="fish" v={spec.voice} onChange={pickVoice} />
            {own.length > 0 && <div className="warnline row"><span>직접 올린 음성을 쓰는 장면 {own.length}개는 고른 목소리로 바뀌지 않습니다.</span><button type="button" onClick={() => { if (!confirm(`직접 올린 음성 ${own.length}개를 빼고 고른 목소리로 읽게 할까요? 되돌리기로 복구할 수 있습니다.`)) return; edit((s) => s.scenes.forEach((x) => { if (x.audio?.fp === 'upload' && x.narration.trim()) x.audio = null; })); voiceAll(); }}>이 장면도 바꾸기</button></div>}
            <L t={`말 속도 ${Number(spec.voice.tts_speed || 1).toFixed(2)}`}><input type="range" min={0.7} max={1.5} step={0.05} value={spec.voice.tts_speed || 1} onChange={(e) => edit((s) => { s.voice.tts_speed = Number(e.target.value); })} /></L>
            <div className="row"><button type="button" className="pri" disabled={!!busy || !stale.length || !fish} onClick={voiceAll}>{busy === 'tts' ? '만드는 중…' : stale.length ? `바뀐 장면 ${stale.length}개 음성 만들기` : '모든 장면에 적용됐습니다'}</button></div>
            <p className="mute" style={{ margin: 0 }}>목소리를 선택하면 모든 장면 음성이 바로 바뀝니다. 대사나 말 속도만 바꿨을 때는 위 버튼을 누르거나 [영상 만들기]를 누르면 됩니다.</p>
            <h2>배경음악</h2>
            <p className="mute" style={{ margin: 0 }}>지금: {spec.bgm.url ? spec.bgm.name : '없음'}</p>
            {pickBox('bgm', ['audio'], '보관함에서 음악 고르기')}
            {spec.bgm.url && <><button type="button" onClick={() => edit((s) => { s.bgm.url = ''; s.bgm.name = ''; })}>음악 빼기</button><L t={`음악 크기 ${spec.bgm.v}%`}><input type="range" min={0} max={60} value={spec.bgm.v} onChange={(e) => edit((s) => { s.bgm.v = Number(e.target.value); })} /></L></>}
            <style>{VOICE_PICKER_CSS}</style>
          </fieldset>}

          {tab === 'look' && <fieldset className="card ad-form" disabled={!work}>
            <AdLogo spec={spec} edit={edit} work={work} />
            <h2>폰트</h2>
            <div className="ad-r">{(['title', 'body'] as const).map((k) => <L key={k} t={k === 'title' ? '제목 · 회사명' : '본문 · 자막'}><select value={spec.font[k]} onChange={(e) => edit((s) => { s.font[k] = e.target.value; })}>{VIDEO_FONTS.map((f) => <option key={f.name} value={f.name}>{f.kind.split(' — ')[0]} ({f.name})</option>)}</select></L>)}</div>
            <h2>색 · 뒷배경</h2>
            <div className="row">{THEMES.map((t) => <button type="button" key={t[0]} onClick={() => edit((s) => { Object.assign(s.bg, t[1], { type: 'color' }); s.line = t[2]; s.ink = t[3]; s.title.forEach((l, i) => { l.c = t[4][i]; }); [s.badge.c1, s.badge.c2] = t[5]; s.tag.c = t[6]; })}><i style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 7, marginRight: 6, verticalAlign: -2, border: '1px solid #8888', background: `linear-gradient(135deg, ${t[1].c3}, ${t[1].c2})` }} />{t[0]}</button>)}</div>
            <div className="ad-r"><L t="뒷배경 종류"><select value={spec.bg.type} onChange={(e) => edit((s) => { s.bg.type = e.target.value as any; })}><option value="color">색과 무늬</option><option value="media">영상 · 사진</option></select></L><L t="기본 글자색">{color(spec.ink, (c) => edit((s) => { s.ink = c; }))}</L><L t="선 · 무늬 색">{color(spec.line, (c) => edit((s) => { s.line = c; }))}</L></div>
            {spec.bg.type === 'media' ? <>{pickBox('bg', ['video', 'image'], '보관함에서 뒷배경 고르기')}{frame(spec.bg.media, (x) => edit((s) => { s.bg.media = { ...s.bg.media!, ...x }; }))}<L t={`어둡게 ${spec.bg.dim}%`}><input type="range" min={0} max={90} value={spec.bg.dim} onChange={(e) => edit((s) => { s.bg.dim = Number(e.target.value); })} /></L></> : <div className="ad-r"><L t="위쪽">{color(spec.bg.c1, (c) => edit((s) => { s.bg.c1 = c; }))}</L><L t="아래쪽">{color(spec.bg.c2, (c) => edit((s) => { s.bg.c2 = c; }))}</L><L t="빛">{color(spec.bg.c3, (c) => edit((s) => { s.bg.c3 = c; }))}</L><L t="무늬"><select value={spec.bg.pat} onChange={(e) => edit((s) => { s.bg.pat = e.target.value as any; })}><option value="wave">물결 선</option><option value="dots">점</option><option value="grid">격자</option><option value="none">없음</option></select></L></div>}
          </fieldset>}

          {tab === 'five' && <>
            <div className="card">
              <h2>완성 영상</h2>
              {live(ad.status) && <><div className="kprog-bar" style={{ height: 8, background: '#e3e7f1', borderRadius: 4, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${ad.progress?.pct || 0}%`, background: 'var(--pri)' }} /></div><p className="mute">{ad.progress?.msg}{ad.progress?.requested_at && ad.status === 'queued' && ` (${Math.max(0, Math.round((Date.now() - Date.parse(ad.progress.requested_at)) / 1000))}초 지남, 보통 2~4분)`}{ad.progress?.run_url && <> · <a href={ad.progress.run_url} target="_blank" rel="noreferrer">GitHub 로그</a></>}</p></>}
              {ad.error && <p className="over" style={{ whiteSpace: 'pre-line' }}>{ad.error}</p>}
              {gh?.message && (live(ad.status) || gh.conclusion === 'failure') && <div id="gh-state" className={gh.state === 'not_found' || gh.state === 'error' || gh.conclusion === 'failure' ? 'warnline' : 'mute'} style={{ display: 'grid', gap: 6 }}>
                <span>{gh.message}{gh.run_url && <> · <a href={gh.run_url} target="_blank" rel="noreferrer">GitHub 에서 보기</a></>}</span>
                {gh.blocking?.map((b: any) => <a key={b.url} href={b.url} target="_blank" rel="noreferrer">기다리는 이전 실행 보기</a>)}
                {work && live(ad.status) && gh.blocking?.length > 0 && <div><button type="button" id="unblock" className="pri" disabled={!!busy} onClick={() => run('unblock', async () => { const r = await api('/api/ads', { action: 'unblock', id: params.id }); setMsg(r.canceled ? '이전 실행을 취소했습니다. 1분 안에 새 렌더가 시작됩니다' : '이전 실행이 이미 끝났습니다. 곧 시작됩니다'); await load(); })}>{busy === 'unblock' ? '취소하는 중…' : '이전 실행 취소하고 바로 시작'}</button></div>}
                {gh.log_tail?.length > 0 && <details><summary>실패 기록</summary><pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12, margin: 0 }}>{gh.log_tail.join('\n')}</pre></details>}
              </div>}
              {ad.video_url ? <div className="row" style={{ alignItems: 'flex-end' }}><video key={ad.video_url} src={ad.video_url} controls playsInline style={{ maxWidth: 220 }} /><a className="ad-file" href={dlUrl(ad.video_url, ad.name)}>영상 내려받기</a></div> : !live(ad.status) && <p className="mute">아직 만들지 않았습니다. 위쪽 [영상 만들기]를 눌러 주세요.</p>}
              {isVer && ad.psych && <><h2 style={{ marginTop: 14 }}>이 버전의 설계</h2><Ver p={ad} />{ad.psych.checks?.length > 0 && ad.status === 'draft' && <p className="warnline">위 내용을 확인하고 고친 뒤 [영상 만들기]를 누르세요.</p>}</>}
            </div>
            {!isVer && <div className="card">
              <h2>구매심리 5버전</h2>
              <p className="mute">완성된 화면과 대사를 AI 가 분석해, 세부 타겟마다 심리 요소가 다른 광고 5편을 쓰고 음성과 영상까지 만듭니다. 숫자와 출처는 원본 그대로 유지합니다.</p>
              <fieldset className="ad-form" disabled={!work} style={{ border: 0, padding: 0, margin: 0 }}>
                <label className="row"><input type="checkbox" checked={!!ad.auto_variants} onChange={(e) => { const v = e.target.checked; setAd({ ...ad, auto_variants: v }); api('/api/ads', { action: 'save', id: params.id, auto_variants: v }).catch((x) => setMsg(`⚠ ${x.message}`)); }} /> 영상이 처음 완성되면 자동으로 5버전 만들기</label>
                <L t="세부 타겟 (한 줄에 하나, 비우면 AI 가 정함)"><textarea style={{ minHeight: 90 }} value={spec.targets} placeholder={'예)\n설비 교체를 앞둔 금속가공업 대표\n원자재 대금이 몰린 식품 제조업 대표'} onChange={(e) => edit((s) => { s.targets = e.target.value; })} /></L>
                <button type="button" className="pri" disabled={!!busy || ad.status !== 'done' || ad.variants_state === 'running'} onClick={() => run('five', async () => { await flush(); }).then(five)}>{ad.variants_state === 'running' ? '분석하고 쓰는 중… (1~4분)' : kids.length ? '새로 5버전 더 만들기' : '지금 5버전 만들기'}</button>
              </fieldset>
              {ad.variants_state === 'failed' && <p className="over">{ad.variants_error}</p>}
              {ad.analysis && <details style={{ marginTop: 12 }}><summary>원본 분석 결과</summary><p>{ad.analysis.summary}</p>
                {(['visual', 'script', 'gaps'] as const).map((k) => ad.analysis[k]?.length ? <div key={k}><b>{{ visual: '화면', script: '대사', gaps: '보완할 점' }[k]}</b><ul>{ad.analysis[k].map((x: any, i: number) => <li key={i}>{String(x)}</li>)}</ul></div> : null)}
                {ad.analysis.psych?.length > 0 && <table><tbody>{ad.analysis.psych.map((x: any, i: number) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{psychName(x.key)}</td><td>{x.score}/5</td><td>{x.why}</td></tr>)}</tbody></table>}</details>}
              <div className="ad-kids">{kids.map((k) => { const [l, c] = STATUS[k.status]; return <div key={k.id}>
                {k.video_url ? <video src={k.video_url} poster={k.thumb_url || undefined} controls playsInline preload="none" /> : <div className="ad-ph">{k.status === 'draft' && k.psych?.checks?.length ? '확인 필요' : l}{k.status === 'rendering' ? ` ${k.progress?.pct || 0}%` : ''}</div>}
                <div><b>{k.variant_no}. {k.target}</b> <span className={`tag ${c}`}>{l}</span></div><Ver p={k} />
                {k.error && <p className="over" style={{ whiteSpace: 'pre-line' }}>{k.error}</p>}
                <div className="row"><Link href={`/admin/ads/${k.id}`}>편집</Link>{k.video_url && <a href={dlUrl(k.video_url, k.name)}>내려받기</a>}{work && !live(k.status) && <button disabled={!!busy} onClick={() => { if (k.psych?.checks?.length && k.status === 'draft' && !confirm(`확인할 점이 있습니다.\n${k.psych.checks.join('\n')}\n그대로 만들까요?`)) return; run('kid', async () => { await api('/api/ads', { action: 'render', id: k.id }); await load(); }); }}>{k.status === 'done' ? '다시 만들기' : '영상 만들기'}</button>}</div>
              </div>; })}</div>
            </div>}
          </>}
        </div>
      </div>
      <style>{`
        #ad-ed .ad-cols{display:grid;grid-template-columns:minmax(260px,420px) minmax(0,1fr);gap:20px;align-items:start}
        #ad-ed .ad-stage{position:sticky;top:12px}
        #ad-ed .ad-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0;margin-inline:0}
        #ad-ed .ad-form h2{margin:4px 0 0}
        #ad-ed .ad-r{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;align-items:end}
        #ad-ed .af{display:grid;gap:4px;min-width:0}
        #ad-ed .af>span{font-size:12px;color:var(--mute)}
        #ad-ed .af input,#ad-ed .af select,#ad-ed .af textarea{width:100%;min-width:0;font-family:inherit;font-size:14px}
        #ad-ed .af input[type=color]{height:38px;padding:3px}
        #ad-ed .ad-list{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
        #ad-ed .ad-list>button{min-width:0;display:flex;gap:10px;text-align:left;align-items:center}
        #ad-ed .ad-list>button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        #ad-ed .ad-list small{white-space:nowrap}
        #ad-ed .ad-file{padding:8px 14px;border-radius:8px;background:var(--pri);color:#fff;text-decoration:none}
        #ad-ed .ad-kids{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin-top:14px}
        #ad-ed .ad-kids>div{border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}
        #ad-ed .ad-kids video,#ad-ed .ad-ph{width:100%;max-width:none;aspect-ratio:9/16;border-radius:8px;background:#0b1b3f;color:#c9d5f5;display:grid;place-items:center}
        @media(max-width:900px){#ad-ed .ad-cols{grid-template-columns:minmax(0,1fr)}#ad-ed .ad-stage{position:static}}
      `}</style>
    </div>
  );
}

function Ver({ p }: { p: any }) {
  const y = p.psych || {};
  return <div style={{ fontSize: 13, display: 'grid', gap: 4 }}>
    <div className="row" style={{ gap: 4 }}>{(y.names || []).map((n: string) => <span key={n} className="tag">{n}</span>)}</div>
    {y.situation && <span>{y.situation}</span>}{y.why && <span className="mute">{y.why}</span>}
    {y.checks?.length > 0 && <span className="over">{y.checks.join(' · ')}</span>}
  </div>;
}
