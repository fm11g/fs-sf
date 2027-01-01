import { NextRequest, NextResponse } from 'next/server';
import { hydrateEnv } from '@/lib/secrets';
import { getSettings } from '@/lib/settings';
import { sbAdmin } from '@/lib/supabase/server';
import { warmTrends } from '@/lib/trends';

export const maxDuration = 300;
export const dynamic = 'force-dynamic';

/** Vercel Cron (매일 05:00 KST): 종류별 인기 쇼츠를 미리 찾아 분석 — 06:10 자동 생산이 바로 씀 */
export async function GET(req: NextRequest) {
  await hydrateEnv();
  const secret = process.env.CRON_SECRET;
  const viaSecret = !!secret && req.headers.get('authorization') === `Bearer ${secret}`;
  const viaWorker = !!process.env.WORKER_SECRET && req.headers.get('x-worker-secret') === process.env.WORKER_SECRET;
  const viaVercel = !secret && /vercel-cron/i.test(req.headers.get('user-agent') || '');
  if (!viaSecret && !viaWorker && !viaVercel) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if ((await getSettings()).trend_off === true) return NextResponse.json({ skipped: '설정에서 끔' });
  if (!viaSecret && !viaWorker) {
    const db = sbAdmin();
    const { data } = await db.from('app_secrets').select('value').eq('key', '_CRON_TREND').maybeSingle();
    if (data && Date.now() - Number(data.value) < 20 * 3600e3) return NextResponse.json({ skipped: '오늘 이미 실행됨' });
    await db.from('app_secrets').upsert({ key: '_CRON_TREND', value: String(Date.now()), updated_by: 'cron' });
  }
  return NextResponse.json({ result: await warmTrends() });
}
