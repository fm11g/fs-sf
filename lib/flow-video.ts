/**
 * Flow 영상 — 공장 서버 쪽 (프롬프트 조립 · 생성 · 첨부함 저장 · 사용량 기록)
 * 생성 엔진 자체는 worker/video/flow-core.ts (렌더 워커와 공용)
 */
import { randomUUID } from 'node:crypto';
import { sbAdmin } from './supabase/server';
import { ask } from './llm';
import { logUsage } from './usage';
import { buildFlowPrompt, flowCfgOf, generateFlowClip, type FlowImage, type FlowMode } from '@/worker/video/flow-core';

export const flowKey = () => String(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || '');

/** 장면 → 프롬프트 (자료화면은 AI 가 영문 장면 묘사를 한 줄 써 줌 · 실패하면 제목으로 조립) */
export async function scenePrompt(c: any, s: any, sceneId: string, mode: FlowMode, useAi = true) {
  const g = (c.design?.scenes || []).find((x: any) => x.id === sceneId) || {};
  const sc = (c.script?.scenes || []).find((x: any) => x.id === sceneId) || {};
  const narration = (typeof g.narration === 'string' && g.narration.trim()) ? g.narration : sc.narration || '';
  let visual = '';
  if (mode === 'broll' && useAi) {
    try {
      const r = await ask<{ visual: string }>({
        task: 'design', maxTokens: 600,
        system: 'You write one concrete English shot description for an AI video model (Google Flow / Veo). Photorealistic B-roll for a Korean policy-finance news short. No text, no logos, no real people or brands.',
        prompt: `Scene narration (Korean): ${narration}\nSlide layout: ${g.layout || ''}\nOn-screen headline: ${String(g.headline || '').replace(/\n/g, ' ')}\nKicker: ${g.kicker || ''}\nTarget line: ${g.sub || ''}\nEmphasis: ${g.emphasis || ''}\nSource: ${g.source || ''}\nItems: ${(g.items || []).map((x: any) => (typeof x === 'string' ? x : x?.text || x?.title || '')).filter(Boolean).join(' / ')}\nTopic: ${c.topic || ''}\n\nThe text will be overlaid by the editor, so the video itself must contain NO text. Describe ONE realistic shot (place, subject, action, mood, lighting) that visually supports this narration, 1–2 sentences, in English.\nJSON: { "visual": "" }`,
        meta: { contentId: c.id, step: 'design', task: 'flow_prompt' },
      });
      visual = String(r.data?.visual || '').trim();
    } catch { /* 제목으로 조립 */ }
  }
  const firstFrame = mode === 'anchor' && !!s.flow_anchor_image;
  return {
    prompt: buildFlowPrompt({ mode, narration, headline: g.headline, kicker: g.kicker, sub: g.sub, topic: c.topic, visual, anchorLook: s.flow_anchor_look, voice: s.flow_voice, style: s.flow_style, firstFrame }),
    narration, firstFrame,
  };
}

async function imageOf(url: string): Promise<FlowImage | undefined> {
  if (!/^https:\/\//.test(url || '')) return undefined;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`기준 이미지를 받지 못했습니다 (${r.status})`);
  const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0];
  return { data: Buffer.from(await r.arrayBuffer()).toString('base64'), mime };
}

/** 생성 → media 버킷 → content_assets 에 등록 (편집기 자료 목록에 바로 보임) */
export async function makeFlowClip(c: { id: string; slug: string }, s: any, o: { prompt: string; mode: FlowMode; sceneId?: string; firstFrame?: boolean; by?: string }) {
  const cfg = flowCfgOf(s, flowKey());
  const image = o.firstFrame && s.flow_anchor_image ? await imageOf(s.flow_anchor_image) : undefined;
  let clip;
  try {
    clip = await generateFlowClip(o.prompt, cfg, image);
  } catch (e: any) {
    await logUsage([{ kind: 'video', platform: 'gemini', model: cfg.model || cfg.backend, units: 0, unit: '초', ok: false, error: e.message }], { contentId: c.id, step: 'design', task: 'flow_video', by: o.by });
    throw e;
  }
  const db = sbAdmin();
  const path = `contents/${c.slug}/assets/flow-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}.mp4`;
  const up = await db.storage.from('media').upload(path, clip.buf, { contentType: clip.mime, upsert: false });
  if (up.error) throw new Error(`저장 실패: ${up.error.message}`);
  const url = db.storage.from('media').getPublicUrl(path).data.publicUrl;
  const label = o.mode === 'anchor' ? 'AI 아나운서' : o.mode === 'broll' ? '자료화면' : '직접 입력';
  const { data: asset, error } = await db.from('content_assets').insert({
    content_id: c.id, kind: 'video', path, url, name: `Flow ${label}${o.sceneId ? ` · ${o.sceneId}` : ''}.mp4`, mime: clip.mime, size: clip.buf.length,
    width: 720, height: 1280, duration: clip.duration, note: `Flow ${label} · ${clip.model} · ${(clip.ms / 1000).toFixed(0)}초 걸림\n${o.prompt.slice(0, 380)}`, step: 'design', created_by: o.by || 'flow',
  }).select('*').single();
  if (error) throw new Error(error.message);
  await logUsage([{ kind: 'video', platform: 'gemini', model: clip.model, units: clip.duration || 8, unit: '초', ms: clip.ms }], { contentId: c.id, step: 'design', task: 'flow_video', by: o.by });
  return { asset, clip: { model: clip.model, backend: clip.backend, ms: clip.ms, duration: clip.duration } };
}
