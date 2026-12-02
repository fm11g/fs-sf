'use client';

/** 설정 > 엔딩 카드 — 모든 영상 맨 끝에 오늘의 정책자금 로고 + 사이트 주소 (영상별로는 편집기에서 끄기 · 문구 변경) */
export default function OutroPanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const set = (k: string, val: any) => setV({ ...v, [k]: val });
  const on = v.outro_on !== false;
  const url = (v.outro_url || v.tpf_site_url || 'https://todaypolicyfund.co.kr').replace(/^https?:\/\//, '').replace(/\/$/, '');
  return (
    <div className="card" id="tpf-outro">
      <h2>🏁 엔딩 카드 (로고 + 사이트 주소)</h2>
      <div className="oc-wrap">
        <div className="oc-form">
          <label className="row" style={{ gap: 8, fontWeight: 600 }}><input type="checkbox" checked={on} onChange={(e) => set('outro_on', e.target.checked)} /> 모든 영상 끝에 엔딩 카드 넣기</label>
          <div className="slot"><b>사이트 주소</b><input value={v.outro_url || ''} onChange={(e) => set('outro_url', e.target.value.trim())} placeholder={v.tpf_site_url || 'https://todaypolicyfund.co.kr'} /><span className="mute">비우면 오늘의 정책자금 사이트 주소</span></div>
          <div className="slot"><b>아래 한 줄</b><input value={v.outro_tagline || ''} onChange={(e) => set('outro_tagline', e.target.value)} placeholder="내 조건으로 가능한지 무료 확인" /><span /></div>
          <div className="slot"><b>길이 (초)</b><input type="number" min={1.5} max={6} step={0.1} value={v.outro_sec ?? 2.8} onChange={(e) => set('outro_sec', Number(e.target.value))} /><span className="mute">1.5~6초</span></div>
          <div className="slot"><b>로고 이미지 주소 (선택)</b><input value={v.outro_logo_url || ''} onChange={(e) => set('outro_logo_url', e.target.value.trim())} placeholder="비우면 사이트 로고 모양(초록 마크)" /><span className="mute">PNG · SVG 공개 주소</span></div>
          <button className="pri" onClick={onSave}>저장</button>
        </div>
        <div className={`oc-prev ${on ? '' : 'off'}`} aria-label="미리보기">
          {v.outro_logo_url ? <img src={v.outro_logo_url} alt="" style={{ height: 52, objectFit: 'contain' }} /> : (
            <svg width="52" height="52" viewBox="0 0 48 48"><defs><linearGradient id="opg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#20d3be" /><stop offset="1" stopColor="#0b7a70" /></linearGradient></defs><rect x="2" y="2" width="44" height="44" rx="13" fill="url(#opg)" /><path d="M11 31h26" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" /><path d="M16 31a8 8 0 0 1 16 0" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" /><path d="M24 13v3.4M15 17l2.2 2.2M33 17l-2.2 2.2" stroke="#d9fff8" strokeWidth="2.8" strokeLinecap="round" /></svg>
          )}
          <b>{v.brand || '오늘의 정책자금'}</b>
          <small>TODAY POLICY FUND</small>
          <span className="oc-url">{url}</span>
          <em>{v.outro_tagline || '내 조건으로 가능한지 무료 확인'}</em>
        </div>
      </div>
      <style>{`
        #tpf-outro .oc-wrap{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:18px;align-items:start}
        #tpf-outro .oc-prev{aspect-ratio:9/16;border-radius:12px;background:radial-gradient(90% 60% at 50% 42%,#0D1525 0%,#0A1120 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#fff;text-align:center;padding:10px}
        #tpf-outro .oc-prev.off{opacity:.35}
        #tpf-outro .oc-prev b{font-size:17px;margin-top:6px}
        #tpf-outro .oc-prev small{font-size:7px;letter-spacing:.24em;color:#7ff0e1}
        #tpf-outro .oc-url{margin-top:22px;background:#fff;color:#0E1726;font-weight:800;font-size:10px;padding:4px 10px;border-radius:999px;border-left:3px solid #D6282E}
        #tpf-outro .oc-prev em{font-style:normal;font-size:8px;color:#AAB6C8;margin-top:4px}
        @media (max-width:760px){#tpf-outro .oc-wrap{grid-template-columns:1fr}#tpf-outro .oc-prev{max-width:180px;margin:0 auto}}
      `}</style>
    </div>
  );
}
