import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { ensureSteps, newSlug, runStep } from '@/lib/pipeline';
import { claimSlot } from '@/lib/editorial';
import { pickBrief, type Pick } from '@/lib/research-picks';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * 조사 후보 여러 개를 각각 새 콘텐츠로 만들어 조사까지 바로 실행
 * { fromId, picks: [{ topic, program, agency, amount, why, deadline_iso, url }] }  (최대 3개, 동시에 조사)
 */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'board', 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  const picks: Pick[] = (Array.isArray(b.picks) ? b.picks : []).filter((p: any) => p && String(p.topic || '').trim()).slice(0, 3);
  if (!picks.length) return NextResponse.json({ error: '고른 후보가 없습니다' }, { status: 400 });
  const db = sbAdmin();
  const made = await Promise.all(picks.map(async (p) => {
    const topic = String(p.topic).trim().slice(0, 120);
    const { data, error } = await db.from('contents').insert({ slug: newSlug(), topic, status: 'working', current_step: 'research' }).select('id, slug').single();
    if (error || !data) return { topic, error: error?.message || '생성 실패' };
    await ensureSteps(data.id);
    await claimSlot(data.id).catch(() => null);
    return { topic, id: data.id, slug: data.slug, pick: p };
  }));
  // 조사는 동시에 (한 요청 안에서 최대 5분)
  const results = await Promise.all(made.map(async (m: any) => {
    if (!m.id) return m;
    try {
      const r: any = await runStep('research', m.id, { feedback: pickBrief(m.pick) });
      return { id: m.id, slug: m.slug, topic: m.topic, state: r?.state ?? 'review', message: r?.message };
    } catch (e: any) {
      return { id: m.id, slug: m.slug, topic: m.topic, state: 'failed', error: String(e.message).slice(0, 200) };
    }
  }));
  return NextResponse.json({ from: b.fromId || null, created: results });
}
