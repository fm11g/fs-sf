'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { FLOW_MODES, FLOW_OPEN_URL, dialogueCheck, type FlowMode } from '@/worker/video/flow-core';
import { TextIn } from './SceneForm';

/**
 * 영상 편집기 › 장면 › 🎥 Flow 영상
 *  1) 모드 고르기: 자료화면 / AI 아나운서(이 장면 대사를 직접 말함) / 직접 입력
 *  2) [프롬프트 만들기] — 장면 대사·제목으로 Flow 프롬프트 자동 작성 (자료화면은 AI 가 장면 묘사)
 *  3) 셋 중 하나로 영상 확보
 *     · [지금 생성]       Gemini(Flow 와 같은 영상 엔진)로 바로 생성 → 이 장면 자료로 들어감 (1~4분)
 *     · [렌더할 때 생성]  예약만 — 렌더 워커가 렌더 직전에 만듦 (기다릴 필요 없음)
 *     · [복사] → Google Flow 에서 직접 생성 → mp4 를 위 '자료 › 새로 올리기'로 올림
 */
export default function FlowBox({ contentId, g, narration, set, sceneIds, onAsset }: {
  contentId: string; g: any; narration: string; sceneIds: string[];
  set: (fn: (s: any) => void) => void; onAsset: () => void;
}) {
  const f = g.media?.flow;
  const [mode, setMode] = useState<FlowMode>((f?.mode as FlowMode) || 'broll');
  const [prompt, setPrompt] = useState<string>(f?.prompt || '');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [open, setOpen] = useState(true);
  const [t0, setT0] = useState(0);
  const [now, setNow] = useState(0);
  // 다른 장면으로 옮기면 그 장면 값으로
  useEffect(() => { setMode((g.media?.flow?.mode as FlowMode) || 'broll'); setPrompt(g.media?.flow?.prompt || ''); setMsg(null); }, [g.id]);
  useEffect(() => { if (!busy) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [busy]);

  const chk = mode === 'anchor' ? dialogueCheck(narration) : null;
  const make = async (ai = true) => {
    setBusy('prompt'); setMsg(null);
    try {
      const r = await api(`/api/contents/${contentId}/flow`, { action: 'prompt', sceneId: g.id, mode: mode === 'custom' ? 'broll' : mode, ai });
      setPrompt(r.prompt);
      if (!r.hasKey) setMsg({ ok: true, t: 'GEMINI_API_KEY 가 없어 [지금 생성]은 안 됩니다 — 프롬프트를 복사해 Google Flow 에서 만든 뒤 mp4 를 올리세요' });
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };
  const apply = (asset: { url: string; duration?: number }, status: 'done' | 'queued', model?: string) => set((s) => {
    const speak = mode === 'anchor';
    const base = { ...(s.media || {}) };
    if (status === 'done') Object.assign(base, { url: asset.url, kind: 'video', fit: 'cover', duration: asset.duration || 8, label: speak ? '' : base.label || '자료화면' });
    if (status === 'queued') { delete base.url; }
    if (speak) Object.assign(base, { speak: true, volume: 1, dim: 0 }); else { delete base.speak; if (base.volume === 1) delete base.volume; if (base.dim === 0) delete base.dim; }
    base.flow = { mode, prompt, status, model, at: new Date().toISOString(), firstFrame: speak || undefined };
    s.media = base;
    // 아나운서 장면은 글자 카드를 숨기고 영상 + 자막만 (원하면 '요소'에서 다시 켬)
    if (speak) s.hideLayout = true; else if (s.hideLayout && s.media?.flow) delete s.hideLayout;
  });
  const gen = async () => {
    if (!prompt.trim()) return setMsg({ ok: false, t: '먼저 [프롬프트 만들기]를 누르세요' });
    if (!confirm(`Gemini 로 ${mode === 'anchor' ? 'AI 아나운서' : '자료화면'} 영상 1편(약 8초)을 만듭니다.\n유료(영상 1편 약 1달러 안팎)이며 1~4분 걸립니다. 진행할까요?`)) return;
    setBusy('gen'); setMsg(null); setT0(Date.now()); setNow(Date.now());
    try {
      const r = await api(`/api/contents/${contentId}/flow`, { action: 'generate', sceneId: g.id, mode, prompt, firstFrame: mode === 'anchor' });
      apply(r.asset, 'done', r.clip?.model);
      onAsset();
      setMsg({ ok: true, t: `완료 — ${r.clip?.duration ?? '?'}초 영상 · ${(r.clip?.ms / 1000).toFixed(0)}초 걸림 · 이 장면 자료로 넣었습니다 (저장을 눌러야 반영)` });
    } catch (e: any) { setMsg({ ok: false, t: /504|시간|timeout|aborted/i.test(e.message) ? `시간 초과 — [렌더할 때 생성]으로 예약하면 렌더 서버가 기다려서 만듭니다 (${e.message})` : e.message }); }
    setBusy('');
  };
  const queue = () => {
    if (!prompt.trim()) return setMsg({ ok: false, t: '먼저 [프롬프트 만들기]를 누르세요' });
    apply({ url: '' }, 'queued');
    setMsg({ ok: true, t: '예약했습니다 — 저장 후 렌더하면 렌더 서버가 이 장면 영상을 먼저 만들고 넣습니다' });
  };
  const copy = async (t: string, what = '프롬프트') => { await navigator.clipboard.writeText(t); setMsg({ ok: true, t: `${what}를 복사했습니다 — Google Flow 에 붙여넣고 9:16 으로 생성하세요` }); };
  const copyAll = async () => {
    setBusy('all'); setMsg(null);
    try {
      const out: string[] = [];
      for (const [i, id] of sceneIds.entries()) {
        const r = await api(`/api/contents/${contentId}/flow`, { action: 'prompt', sceneId: id, mode: mode === 'custom' ? 'broll' : mode, ai: false });
        out.push(`===== 장면 ${i + 1} (${id}) =====\n${r.prompt}`);
      }
      await copy(out.join('\n\n'), `전체 ${sceneIds.length}장면 프롬프트`);
    } catch (e: any) { setMsg({ ok: false, t: e.message }); }
    setBusy('');
  };

  return (
    <div className="flow-box">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b style={{ fontSize: 13 }}>✨ Gemini 영상 만들기 — 이 슬라이드 내용으로 {f?.status === 'queued' ? <span className="fb-tag q">렌더할 때 생성 예약</span> : f?.status === 'done' ? <span className="fb-tag d">생성됨</span> : f?.status === 'error' ? <span className="fb-tag e" title={f.error}>실패</span> : null}</b>
      </div>
      {open && (
        <>
          <div className="fb-modes">
            {FLOW_MODES.map(([k, l, d]) => (
              <button key={k} className={mode === k ? 'on' : ''} title={d} onClick={() => setMode(k)}>{l}</button>
            ))}
          </div>
          <p className="mute fb-d">{FLOW_MODES.find((x) => x[0] === mode)?.[2]}</p>
          {chk && <p className={`fb-chk ${chk.ok ? '' : 'bad'}`}>🎙 대사 {chk.msg}{!chk.ok && ' — 장면 탭의 대사를 줄이면 다시 [프롬프트 만들기]'}</p>}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {mode !== 'custom' && <button disabled={!!busy} onClick={() => make(true)}>{busy === 'prompt' ? '작성 중…' : prompt ? '프롬프트 다시 만들기' : '프롬프트 만들기'}</button>}
            <button disabled={!prompt} onClick={() => copy(prompt)}>복사</button>
            <a className="btn" href={FLOW_OPEN_URL} target="_blank" rel="noreferrer">Google Flow 열기 ↗</a>
            <button disabled={!!busy} onClick={copyAll} title="모든 장면 프롬프트를 한 번에 복사 (Flow 에서 몰아서 만들 때)">{busy === 'all' ? '모으는 중…' : '전체 장면 복사'}</button>
          </div>
          <TextIn multiline rows={7} value={prompt} onCommit={setPrompt} placeholder={mode === 'custom' ? '영문 권장 — 9:16 · 8초 · 장면 · 카메라 · 소리 · 글자 금지 …' : '[프롬프트 만들기]를 누르면 장면 대사·제목으로 채워집니다 (직접 고쳐도 됩니다)'} style={{ width: '100%', fontSize: 12, fontFamily: 'ui-monospace, monospace' }} />
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <button className="pri" disabled={!!busy || !prompt} onClick={gen}>{busy === 'gen' ? `생성 중… ${Math.round((now - t0) / 1000)}초` : '지금 생성'}</button>
            <button disabled={!!busy || !prompt} onClick={queue}>렌더할 때 생성</button>
            {f && <button disabled={!!busy} onClick={() => set((s) => { if (s.media?.flow) { const m = { ...s.media }; delete m.flow; if (m.speak) { delete m.speak; delete m.volume; delete m.dim; delete s.hideLayout; } s.media = m.url ? m : undefined; if (!s.media) delete s.media; } })}>Flow 설정 빼기</button>}
          </div>
          <p className="mute fb-d">Google Flow 에서 직접 만들었다면 위 <b>자료 › 고르기 › 새로 올리기</b>로 mp4 를 올리세요. {mode === 'anchor' && '아나운서 영상은 영상 속 목소리로 말하므로 이 장면은 AI 목소리를 쓰지 않습니다.'}</p>
          {msg && <p className={`fb-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.t}</p>}
        </>
      )}
      <style>{`
        .flow-box{border:1px dashed var(--line,#dde3ee);border-radius:10px;padding:10px;margin:8px 0;background:#fbfcff}
        .flow-box .fb-modes{display:flex;gap:4px;margin:8px 0 2px}
        .flow-box .fb-modes button{flex:1;font-size:12px}
        .flow-box .fb-modes button.on{background:var(--pri,#2b6cdf);color:#fff;border-color:var(--pri,#2b6cdf)}
        .flow-box .fb-d{font-size:11.5px;margin:4px 0}
        .flow-box .fb-chk{font-size:12px;margin:4px 0;color:#0a7a3d}
        .flow-box .fb-chk.bad{color:#c2410c}
        .flow-box .fb-msg{font-size:12px;margin:6px 0 0}
        .flow-box .fb-msg.ok{color:#0a7a3d}.flow-box .fb-msg.err{color:#c62828}
        .flow-box .fb-tag{font-size:11px;font-weight:600;padding:1px 6px;border-radius:999px;margin-left:4px}
        .flow-box .fb-tag.q{background:#fff4d6;color:#8a5a00}.flow-box .fb-tag.d{background:#e3f6ea;color:#0a7a3d}.flow-box .fb-tag.e{background:#fde8e8;color:#c62828}
      `}</style>
    </div>
  );
}
