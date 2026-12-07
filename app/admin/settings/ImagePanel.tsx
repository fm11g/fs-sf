'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_MODEL, IMAGE_MODELS, PROVIDER_KO, type ImageProvider } from '@/lib/image-models';

const MODES: { v: string; t: string; d: string }[] = [
  { v: 'auto', t: '자동', d: 'Nano Banana → ChatGPT 순으로 키가 있는 쪽' },
  { v: 'gemini', t: 'Nano Banana', d: 'Gemini API (GEMINI_API_KEY)' },
  { v: 'openai', t: 'ChatGPT', d: 'GPT Image (OPENAI_API_KEY)' },
  { v: 'stock', t: '무료 사진', d: 'Pexels · Unsplash 검색 (예전 방식)' },
  { v: 'none', t: '브랜드 카드', d: '이미지 없이 녹색 카드' },
];

/** 설정 > 홈페이지 연동 > 정보글 대표 이미지 (AI 생성) */
export default function ImagePanel({ v, setV }: { v: any; setV: (x: any) => void }) {
  const [keys, setKeys] = useState<any>(null);
  const [test, setTest] = useState<{ p: ImageProvider; busy?: boolean; img?: string; msg?: string } | null>(null);
  const [scene, setScene] = useState('');
  useEffect(() => { fetch('/api/site').then((r) => r.json()).then((j) => setKeys(j.image_keys || {})).catch(() => {}); }, []);
  const mode = v.image_provider || 'auto';
  const run = async (p: ImageProvider) => {
    setTest({ p, busy: true, msg: `${PROVIDER_KO[p]} 생성 중… (10~60초)` });
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'image_test', provider: p, model: p === 'openai' ? v.image_model_openai : v.image_model_gemini, prompt: scene || undefined }) });
    const j = await r.json().catch(() => ({}));
    setTest(r.ok && j.image ? { p, img: j.image, msg: `${j.model} · ${(j.ms / 1000).toFixed(1)}초 · ${j.kb}KB (저장 안 함 · 설정 저장 전 값도 시험됨)` } : { p, msg: `실패: ${j.error || r.status}` });
  };
  const K = (ok?: boolean) => (ok ? <b style={{ color: '#16a34a' }}>키 있음</b> : <span className="mute">키 없음</span>);
  return (
    <>
      <h2 style={{ marginTop: 16 }}>🎨 정보글 대표 이미지 <span className="mute">AI 가 글 주제에 맞춰 그림 → 홈페이지 관리자가 제목·분류를 얹어 1200×630 카드로</span></h2>
      <div className="slot">
        <b>만드는 방법</b>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {MODES.map((m) => (
            <button key={m.v} className={mode === m.v ? 'pri' : ''} title={m.d} onClick={() => setV({ ...v, image_provider: m.v })}>{m.t}</button>
          ))}
        </div>
        <span className="mute">{MODES.find((m) => m.v === mode)?.d} · 키: Nano Banana {K(keys?.gemini)} · ChatGPT {K(keys?.openai)} · Pexels {K(keys?.pexels)}</span>
      </div>
      {(['gemini', 'openai'] as ImageProvider[]).map((p) => {
        const field = p === 'openai' ? 'image_model_openai' : 'image_model_gemini';
        return (
          <div className="slot" key={p}>
            <b>{PROVIDER_KO[p]} 모델</b>
            <div className="row" style={{ gap: 6 }}>
              <input list={`imgm-${p}`} value={v[field] || ''} placeholder={DEFAULT_MODEL[p]} onChange={(e) => setV({ ...v, [field]: e.target.value.trim() })} style={{ flex: 1, minWidth: 0 }} />
              <datalist id={`imgm-${p}`}>{IMAGE_MODELS[p].map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</datalist>
              <button disabled={!!test?.busy} onClick={() => run(p)}>시험 생성</button>
            </div>
            <span className="mute">{IMAGE_MODELS[p].find((m) => m.id === (v[field] || DEFAULT_MODEL[p]))?.label || '직접 입력한 모델'} · 목록에 없는 새 모델 ID 도 입력 가능</span>
          </div>
        );
      })}
      <div className="slot">
        <b>ChatGPT 품질</b>
        <select value={v.image_quality || 'medium'} onChange={(e) => setV({ ...v, image_quality: e.target.value })}>
          <option value="low">낮음 (가장 저렴)</option><option value="medium">보통 (추천)</option><option value="high">높음 (비쌈)</option>
        </select>
        <span className="mute">GPT Image 에만 적용 · 대표 카드는 1200×630 으로 줄어들어 보통이면 충분</span>
      </div>
      <div className="slot">
        <b>실패하면 다른 제공자로</b>
        <input type="checkbox" checked={v.image_fallback !== false} onChange={(e) => setV({ ...v, image_fallback: e.target.checked })} style={{ justifySelf: 'start' }} />
        <span className="mute">Nano Banana ↔ ChatGPT 서로 예비 · 둘 다 실패하면 무료 사진(키 있을 때) → 브랜드 카드</span>
      </div>
      <div className="slot">
        <b>공통 스타일 덧붙이기</b>
        <input value={v.image_style || ''} placeholder="예: soft pastel tones, overhead angle, minimal props" onChange={(e) => setV({ ...v, image_style: e.target.value })} />
        <span className="mute">모든 그림에 붙는 영문 지시 (기본: 실사 보도사진 톤 · 글자·로고·실존 인물 없음 · 왼쪽 아래는 제목 자리)</span>
      </div>
      <div className="slot">
        <b>본문 문단 이미지</b>
        <select value={v.post_images_mode === 'stills' ? 'stills' : 'ai'} onChange={(e) => setV({ ...v, post_images_mode: e.target.value })}>
          <option value="ai">문단마다 AI 이미지 만들어 넣기</option>
          <option value="stills">렌더 정지 화면 4장 (예전 방식)</option>
        </select>
        <span className="mute">소제목(##) 문단 뒤에 고르게 배치 · FAQ·마무리는 건너뜀 · 작업대 07 정보글에서 글마다 바꿀 수 있음</span>
      </div>
      {v.post_images_mode !== 'stills' && (
        <div className="slot">
          <b>문단 이미지 개수</b>
          <input type="number" min={0} max={8} value={v.post_images ?? 3} onChange={(e) => setV({ ...v, post_images: Math.max(0, Math.min(8, Number(e.target.value) || 0)) })} style={{ width: 80 }} />
          <span className="mute">글 한 편에 넣을 장 수 (0~8 · 기본 3 · 0 이면 정지 화면) — 장당 이미지 생성 비용</span>
        </div>
      )}
      <div className="slot">
        <b>시험 장면</b>
        <input value={scene} placeholder="비우면 '소규모 제조 작업장' 장면으로 시험" onChange={(e) => setScene(e.target.value)} />
        <span className="mute">시험 생성도 API 비용이 듭니다</span>
      </div>
      {test && (
        <div className="imgtest">
          {test.img ? <img src={test.img} alt="시험 생성 결과" /> : <div className="imgtest-ph">{test.busy ? '⏳' : '—'}</div>}
          <p className="mute">{test.msg}</p>
        </div>
      )}
    </>
  );
}
