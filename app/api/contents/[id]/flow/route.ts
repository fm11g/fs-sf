import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { can, canStep } from '@/lib/perms';
import { getSettings } from '@/lib/settings';
import { flowKey, makeFlowClip, scenePrompt } from '@/lib/flow-video';
import { dialogueCheck, type FlowMode } from '@/worker/video/flow-core';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 영상 생성은 보통 1~4분

const bad = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const MODES = ['broll', 'anchor', 'custom'];

/**
 * 영상 편집기 › 🎥 Flow 영상
 *  { action:'prompt', sceneId, mode, ai? }            → 장면에 맞는 Flow 프롬프트 (Google Flow 에 붙여넣기 · 바로 생성 공용)
 *  { action:'generate', sceneId, mode, prompt, firstFrame? } → Gemini 로 생성 → 첨부함 등록 → asset
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board', 'view');
  if (g.deny) return g.deny;
  if (!(canStep(g.me, 'design', 'work') || can(g.me, 'board', 'work'))) return bad('디자인 단계 작업 권한이 필요합니다', 403);
  const b = await req.json().catch(() => ({}));
  const mode = (MODES.includes(b.mode) ? b.mode : 'broll') as FlowMode;
  const { data: c } = await sbAdmin().from('contents').select('id, slug, topic, script, design').eq('id', params.id).single();
  if (!c) return bad('콘텐츠 없음', 404);
  const s: any = await getSettings();
  try {
    if (b.action === 'prompt') {
      const r = await scenePrompt(c, s, String(b.sceneId || ''), mode, b.ai !== false);
      return NextResponse.json({ ...r, check: mode === 'anchor' ? dialogueCheck(r.narration) : null, hasKey: flowKey().length > 10 });
    }
    if (b.action === 'generate') {
      const prompt = String(b.prompt || '').trim();
      if (prompt.length < 20) return bad('프롬프트가 비어 있습니다 — [프롬프트 만들기]를 먼저 누르세요');
      if (flowKey().length < 10) return bad('GEMINI_API_KEY 가 없습니다 — [연결·키 › 오늘의 정책자금 사이트]에 넣으세요. (키 없이 쓰려면 프롬프트를 복사해 Google Flow 에서 만든 뒤 mp4 를 올리세요)');
      const r = await makeFlowClip(c, s, { prompt: prompt.slice(0, 6000), mode, sceneId: b.sceneId, firstFrame: !!b.firstFrame, by: g.me.email });
      return NextResponse.json(r);
    }
    return bad('action?');
  } catch (e: any) {
    return bad(e.message || String(e), 500);
  }
}
