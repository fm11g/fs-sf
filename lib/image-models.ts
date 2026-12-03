/** 대표 이미지 AI 모델 목록 (클라이언트·서버 공용 — 서버 의존 없음) */
export type ImageProvider = 'openai' | 'gemini';
export type ImageMode = 'auto' | ImageProvider | 'stock' | 'none';

export const IMAGE_MODELS: Record<ImageProvider, { id: string; label: string }[]> = {
  openai: [
    { id: 'gpt-image-2.5-flare', label: 'GPT Image 2.5 Flare — 빠르고 품질 좋음 (추천)' },
    { id: 'gpt-image-2.5-sunburst', label: 'GPT Image 2.5 Sunburst — 정밀 · 느림' },
    { id: 'gpt-image-2', label: 'GPT Image 2' },
    { id: 'gpt-image-1.5', label: 'GPT Image 1.5' },
    { id: 'gpt-image-1-mini', label: 'GPT Image 1 mini — 저렴' },
  ],
  gemini: [
    { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 — 기본 주력 (추천)' },
    { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2 (Gemini 3.1 Flash Image)' },
    { id: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite — 가장 빠르고 저렴' },
    { id: 'gemini-3-pro-image', label: 'Nano Banana Pro — 고품질 · 비쌈' },
  ],
};
export const DEFAULT_MODEL: Record<ImageProvider, string> = { openai: 'gpt-image-2.5-flare', gemini: 'gemini-nano-banana-2.1' };
export const PROVIDER_KO: Record<ImageProvider, string> = { openai: 'ChatGPT (GPT Image)', gemini: 'Nano Banana (Gemini)' };

