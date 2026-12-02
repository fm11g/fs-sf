import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { hydrateEnv } from '@/lib/secrets';

export const dynamic = 'force-dynamic';

/** 실제 계정에서 쓸 수 있는 모델 목록 (AI 모델 화면의 고르기 목록) — Claude · OpenAI. 키가 없으면 빈 목록 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'settings');
  if (g.deny) return g.deny;
  await hydrateEnv(true);
  const out: { claude: { id: string; name: string }[]; openai: string[]; errors: string[] } = { claude: [], openai: [], errors: [] };
  const jobs: Promise<void>[] = [];
  if (process.env.ANTHROPIC_API_KEY) jobs.push((async () => {
    try {
      const r = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' }, cache: 'no-store' });
      const j: any = await r.json();
      if (!r.ok) throw new Error(j?.error?.message || r.statusText);
      out.claude = (j.data || []).map((m: any) => ({ id: m.id, name: m.display_name || m.id }));
    } catch (e: any) { out.errors.push(`Claude: ${e.message}`); }
  })());
  if (process.env.OPENAI_API_KEY) jobs.push((async () => {
    try {
      const r = await fetch(`${(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')}/models`, { headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, cache: 'no-store' });
      const j: any = await r.json();
      if (!r.ok) throw new Error(j?.error?.message || r.statusText);
      out.openai = (j.data || []).map((m: any) => String(m.id)).filter((id: string) => /^(gpt|o\d|chatgpt)/.test(id) && !/(audio|realtime|tts|transcribe|image|embedding|search|instruct)/.test(id)).sort().reverse();
    } catch (e: any) { out.errors.push(`OpenAI: ${e.message}`); }
  })());
  await Promise.all(jobs);
  return NextResponse.json(out);
}
