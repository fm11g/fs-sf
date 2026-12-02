/** 작업대 · 편집기 · 스타일 고르기 미리보기용 props (렌더 워커와 같은 buildProps) — 클라이언트 전용 */
import { buildProps, narrationOf } from '@/worker/video/props';
import { applyStyle } from './video-style';

export function previewProps(c: any, design: any, preview?: { outro?: any; bgm_volume?: number | null; brand?: string }, style?: any) {
  if (!c?.script?.scenes?.length || !design) return null;
  const d = style ? { ...applyStyle(design, style, { keepCaptionLabel: true }) } : design;
  // 대사를 바꾼 장면은 예전 목소리 길이 대신 예상 길이
  const audio = (c.audio?.scenes || []).filter((a: any) => {
    const s = c.script.scenes.find((x: any) => x.id === a.id);
    const g = d.scenes?.find((x: any) => x.id === a.id);
    return s && (a.text == null ? !g?.narration : a.text === narrationOf(s, g));
  });
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date());
  return buildProps({ script: c.script, design: d }, { brand: d.brand_text || preview?.brand || '오늘의 정책자금', dateLabel, audio, bgmUrl: null, bgmVolume: preview?.bgm_volume ?? null, outro: preview?.outro ?? null });
}
