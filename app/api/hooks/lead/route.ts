import { NextRequest, NextResponse } from 'next/server';
import { hydrateEnv } from '@/lib/secrets';
import { sendLeadAlert } from '@/lib/lead-alert';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * 홈페이지 신청(DB) 즉시 알림 수신 — 홈페이지 Supabase 트리거(sql/08 · pg_net) 또는 관리자 [시험 알림]이 호출
 * 인증: Authorization: Bearer {TPF_ADMIN_KEY} (= 관리자 FACTORY_API_KEY)
 * body: { type: 'lead', lead: {...leads 행}, test?: true }
 */
export async function POST(req: NextRequest) {
  await hydrateEnv();
  const key = String(process.env.TPF_ADMIN_KEY || '');
  const got = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim() || req.headers.get('x-tpf-key') || '';
  if (key.length < 16 || got !== key) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  const b = (await req.json().catch(() => null)) as any;
  const l = b?.lead || b?.record || null;
  if (!l || !(l.name || l.phone)) return NextResponse.json({ error: 'INVALID' }, { status: 400 });
  if (l.status === 'spam') return NextResponse.json({ ok: true, skipped: 'spam' });
  const r = await sendLeadAlert(l, { test: !!b.test });
  return NextResponse.json({ ok: r.status !== 'failed', ...r });
}
