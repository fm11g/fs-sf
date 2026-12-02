'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { NEWS_ROLE_LAYOUT } from '@/lib/motion-guide';
import { previewProps } from '@/lib/preview-props';
import { FrameThumb } from './Frames';

/**
 * 05 디자인 · 모션 — [영상 스타일]에 저장된 스타일 불러오기.
 * 고른 스타일(style_key)로 디자인 단계가 다시 만들어짐. '자동'이면 기본(브리핑 틀 고정 시 언론사 네이비).
 * 카드마다 이 콘텐츠의 첫 장면을 그 스타일로 그려서 보여 줌.
 */
export default function StylePick({ c, preview, mayWork, onRun, onChanged }: { c: any; preview: any; mayWork: boolean; onRun: (fb?: string) => void; onChanged: () => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [def, setDef] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(true);
  useEffect(() => { api('/api/styles').then((d) => { setList(d.styles || []); setDef(d.defaultKey); }).catch((e) => setMsg(`⚠ ${e.message}`)); }, []);

  // 디자인 전이면 대사 화면 글로 임시 장면을 만들어 미리보기
  const base = useMemo(() => c.design?.scenes?.length ? c.design : {
    template: 'news',
    scenes: (c.script?.scenes || []).map((sc: any) => ({ id: sc.id, layout: NEWS_ROLE_LAYOUT[sc.role] || 'headline', ...(sc.on_screen || {}), headline: sc.on_screen?.headline || sc.captions?.[0] || '' })),
  }, [c.design, c.script]);
  const cur: string | null = c.style_key || null;

  const choose = async (key: string | null, andRun: boolean) => {
    setBusy(key || 'auto'); setMsg('');
    try {
      await api(`/api/contents/${c.id}`, { style_key: key }, 'PATCH');
      onChanged();
      const name = key ? list?.find((x) => x.key === key)?.name : '자동';
      if (andRun) { setMsg(`"${name}" 스타일로 디자인을 다시 만듭니다…`); onRun(`영상 스타일 "${name}" 적용 — 색 · 폰트 · 자막 · 화면 장식은 이 스타일로, 장면 문구는 대사 기준 그대로`); }
      else setMsg(`"${name}" 스타일로 정했습니다. [이 스타일로 디자인 만들기]를 누르면 적용됩니다.`);
    } catch (e: any) { setMsg(`⚠ ${e.message}`); }
    setBusy('');
  };
  if (!c.script?.scenes?.length) return null;
  const curName = cur ? list?.find((x) => x.key === cur)?.name || `스타일 #${cur}` : '자동 (브리핑 틀 · 언론사 네이비)';

  return (
    <div className="card" id="tpf-stylepick">
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0 }}>🎨 영상 스타일 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>지금: <b>{curName}</b></span></h2>
        <span className="row" style={{ gap: 6 }}>
          <Link href="/admin/styles" className="mute" style={{ fontSize: 13 }}>스타일 관리 ↗</Link>
          <button onClick={() => setOpen(!open)}>{open ? '접기' : '스타일 고르기'}</button>
        </span>
      </div>
      {open && (
        <>
          <p className="mute" style={{ margin: '6px 0 10px' }}>[영상 스타일]에 저장해 둔 스타일을 불러와 이 숏폼을 그 스타일로 만듭니다. 카드는 이 콘텐츠의 첫 장면을 각 스타일로 그린 모습입니다.</p>
          <div className="sp-grid">
            <div className={`sp-card ${!cur ? 'on' : ''}`}>
              <div className="sp-th">{previewProps(c, base, preview) && <FrameThumb props={previewProps(c, base, preview)!} frame={20} width={150} />}</div>
              <b>자동</b><small>브리핑 틀 고정 · 언론사 네이비 (기본)</small>
              {mayWork && <div className="sp-act">
                <button disabled={!!busy || !cur} onClick={() => choose(null, false)}>{!cur ? '선택됨' : '선택'}</button>
                <button className="pri" disabled={!!busy} onClick={() => choose(null, true)}>{busy === 'auto' ? '…' : c.design ? '다시 만들기' : '만들기'}</button>
              </div>}
            </div>
            {(list || []).map((s) => {
              const p = previewProps(c, base, preview, s.style);
              const on = cur === s.key;
              return (
                <div key={s.key} className={`sp-card ${on ? 'on' : ''}`}>
                  <div className="sp-th">{p && <FrameThumb props={p} frame={20} width={150} />}</div>
                  <b>{s.name}</b>
                  <small>{s.builtin ? '기본 프리셋' : '저장한 스타일'}{s.key === def ? ' · 공장 기본' : ''}</small>
                  {mayWork && <div className="sp-act">
                    <button disabled={!!busy || on} onClick={() => choose(s.key, false)}>{on ? '선택됨' : '선택'}</button>
                    <button className="pri" disabled={!!busy} onClick={() => choose(s.key, true)} title="이 스타일로 05 디자인을 다시 만듦">{busy === s.key ? '…' : '이 스타일로 만들기'}</button>
                  </div>}
                </div>
              );
            })}
            {!list && <p className="mute">스타일 불러오는 중…</p>}
          </div>
          {msg && <p className={msg.startsWith('⚠') ? 'bad' : 'mute'} style={{ margin: '8px 0 0' }}>{msg}</p>}
        </>
      )}
      <style>{`
        #tpf-stylepick .sp-grid{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}
        #tpf-stylepick .sp-card{flex:none;width:166px;border:1px solid var(--line);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:3px}
        #tpf-stylepick .sp-card.on{border-color:var(--pri);box-shadow:0 0 0 2px #c7d2fe}
        #tpf-stylepick .sp-th{width:150px;min-height:120px;border-radius:8px;overflow:hidden;background:#0A1120}
        #tpf-stylepick .sp-card b{font-size:13.5px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #tpf-stylepick .sp-card small{font-size:11.5px;color:var(--mute)}
        #tpf-stylepick .sp-act{display:flex;flex-direction:column;gap:4px;margin-top:6px}
        #tpf-stylepick .sp-act button{font-size:12.5px;padding:6px 8px}
      `}</style>
    </div>
  );
}
