'use client';
import { DEFAULT_ANCHOR, DEFAULT_VOICE, FLOW_DEFAULT_MODEL } from '@/worker/video/flow-core';

/** 설정 › 🎥 Flow 영상 (Gemini 영상 생성 — Google Flow 와 같은 엔진) */
export default function FlowPanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const set = (k: string, val: any) => setV({ ...v, [k]: val });
  const backend = v.flow_backend === 'veo' ? 'veo' : 'omni';
  const auto = v.flow_auto || 'off';
  return (
    <div className="card">
      <h2>🎥 Flow 영상 <span className="mute" style={{ fontWeight: 400, fontSize: 13 }}>영상 편집기 › 장면 › Flow 영상 · 렌더 때 자동 자료화면</span></h2>
      <p className="mute" style={{ marginTop: 0 }}>
        키: [연결·키 › 오늘의 정책자금 사이트]의 <b>GEMINI_API_KEY</b> (결제 등록 프로젝트 · 영상 1편 약 1달러 안팎).
        키 없이도 편집기에서 프롬프트를 복사 → Google Flow 에서 만든 mp4 를 올려 쓸 수 있습니다.
      </p>
      <div className="slot"><b>엔진</b>
        <select value={backend} onChange={(e) => set('flow_backend', e.target.value)}>
          <option value="omni">Gemini Omni Flash (권장 · 정식)</option>
          <option value="veo">Veo (predictLongRunning)</option>
        </select>
        <span className="mute">Veo 3.1 프리뷰는 2026-10-22 종료 → Omni 권장</span>
      </div>
      <div className="slot"><b>모델 이름</b><input value={v.flow_model || ''} placeholder={FLOW_DEFAULT_MODEL[backend]} onChange={(e) => set('flow_model', e.target.value.trim())} /><span className="mute">비우면 {FLOW_DEFAULT_MODEL[backend]}</span></div>
      <div className="slot"><b>해상도</b>
        <select value={v.flow_resolution || '720p'} onChange={(e) => set('flow_resolution', e.target.value)}>
          <option value="360p">360p (초안 · 약 1/3 비용)</option><option value="720p">720p (기본)</option><option value="1080p">1080p (업스케일)</option>
        </select><span className="mute">영상은 1080×1920 으로 맞춰 깔림</span>
      </div>
      <div className="slot"><b>렌더 때 자동</b>
        <select value={auto} onChange={(e) => set('flow_auto', e.target.value)}>
          <option value="off">끔 (편집기에서 고른 장면만)</option>
          <option value="hook">첫 장면만 자료화면 자동</option>
          <option value="broll">자료 없는 장면에 자료화면 자동</option>
        </select>
        {auto === 'broll' ? <label className="row" style={{ gap: 4 }}>최대 <input type="number" min={1} max={9} value={v.flow_auto_max ?? 2} onChange={(e) => set('flow_auto_max', Number(e.target.value) || 1)} style={{ width: 56 }} /> 장면 / 영상</label> : <span className="mute">자동 실행(공장 가동)으로 만드는 영상에도 적용</span>}
      </div>
      <div className="slot"><b>아나운서 기준 사진</b><input value={v.flow_anchor_image || ''} placeholder="https://… (선택 · 같은 얼굴 유지)" onChange={(e) => set('flow_anchor_image', e.target.value.trim())} /><span className="mute">첫 화면으로 써서 장면마다 같은 아나운서 (9:16 상반신 사진 권장)</span></div>
      {v.flow_anchor_image && <div className="slot"><b /><img src={v.flow_anchor_image} alt="" style={{ height: 120, borderRadius: 8, objectFit: 'cover' }} /><span /></div>}
      <div className="slot"><b>아나운서 모습</b><textarea rows={3} value={v.flow_anchor_look || ''} placeholder={DEFAULT_ANCHOR} onChange={(e) => set('flow_anchor_look', e.target.value)} /><span className="mute">영문 권장 · 비우면 기본값</span></div>
      <div className="slot"><b>아나운서 목소리</b><textarea rows={3} value={v.flow_voice || ''} placeholder={DEFAULT_VOICE} onChange={(e) => set('flow_voice', e.target.value)} /><span className="mute">톤 · 속도 · 어미 · 마이크 느낌</span></div>
      <div className="slot"><b>추가 스타일</b><textarea rows={2} value={v.flow_style || ''} placeholder="예: warm morning light, Seoul office district" onChange={(e) => set('flow_style', e.target.value)} /><span className="mute">모든 Flow 프롬프트 끝에 붙음</span></div>
      <button className="pri" onClick={onSave}>저장</button>
    </div>
  );
}
