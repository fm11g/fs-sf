import { db, env, loadSecrets, log, notifySite, setStep, settings } from './env.js';
import { analyzeReference } from './reference.js';
import { render } from './render.js';
import { failCurrent } from './progress.js';
import { publish } from './publish.js';
import { renderAd } from './ad.js';
import { collectChannels } from './channels.js';

const SITE = () => env('SITE_URL').replace(/\/$/, '');

async function call(path: string, body: any) {
  const res = await fetch(`${SITE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-worker-secret': env('WORKER_SECRET') },
    body: JSON.stringify(body),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: ${json.error || res.status}`);
  return json;
}

/**
 * 공장 가동: 승인 가능한 곳까지 자동 진행.
 * - AI 단계는 사이트 API(/api/pipeline/advance)가 실행하고 결정 방식(사람/AI/자동)을 적용
 * - "사람이 결정" 단계에서 검수 대기로 멈춤 → 관리자가 승인 후 다시 진행
 */
async function factory(contentId: string | undefined, topic: string) {
  const s = await settings();
  if (!contentId) contentId = (await call('/api/contents', { topic })).id as string;
  console.log('content', contentId);

  for (let i = 0; i < 20; i++) {
    const r = await call('/api/pipeline/advance', { contentId });
    console.log(`▶ ${r.step ?? '-'}: ${r.action} — ${r.message}`);
    if (r.action === 'continue') continue;
    if (r.action === 'worker' && r.step === 'render') { await render(contentId); continue; }
    if (r.action === 'worker' && r.step === 'publish') {
      if (s.auto_publish) await publish(contentId);
      else await log(contentId, 'factory', 'done', '모든 단계 승인됨 — 관리자에서 게시하세요');
      return;
    }
    await log(contentId, 'factory', 'paused', r.message); // wait_review | running | done
    return;
  }
}

/** 채널 수집 → 사이트에서 댓글 분석·최종 점수·성과 학습 → 편성표 갱신 */
async function channels() {
  const r = await collectChannels();
  try { console.log('분석·점수:', JSON.stringify(await call('/api/channels/analyze', { warnings: r.warnings })).slice(0, 300)); }
  catch (e: any) { console.warn('채널 분석 실패:', e.message); }
  try { console.log('편성:', JSON.stringify(await call('/api/editorial/plan', {})).slice(0, 300)); }
  catch (e: any) { console.warn('편성 실패:', e.message); }
  return r;
}

async function main() {
  await loadSecrets(); // 관리자 [연결·키] 값 적용
  // 광고 렌더: 'render' 신호 + ad_<광고 id> (예전 워크플로에서도 동작) 또는 예전 방식 'ad_render' + AD_ID
  const adId = /^ad_/.test(process.env.CONTENT_ID || '') ? process.env.CONTENT_ID!.slice(3) : process.env.AD_ID || '';
  const mode = process.env.MODE === 'render' && /^ad_/.test(process.env.CONTENT_ID || '') ? 'ad_render' : process.env.MODE || 'factory';
  const contentId = mode === 'ad_render' ? undefined : process.env.CONTENT_ID || undefined;
  const topic = process.env.TOPIC || '';
  let targets: string[] | undefined;
  try { targets = JSON.parse(process.env.TARGETS_JSON || 'null') || undefined; } catch { /* 기본값 */ }

  try {
    if (mode === 'daily') {
      const s = await settings();
      // 조사 시작 전: 내 채널 성과 수집 → 점수 → 편성 (실패해도 생산은 진행)
      try { await channels(); } catch (e: any) { console.warn('채널 단계 실패:', e.message); }
      if (!s.daily_enabled) return console.log('매일 자동 생산 꺼짐 — 종료');
      await factory(undefined, '');
    } else if (mode === 'channels') {
      await channels();
    } else if (mode === 'factory') {
      await factory(contentId, topic);
    } else if (mode === 'render') {
      await render(contentId!);
    } else if (mode === 'publish') {
      await publish(contentId!, targets);
    } else if (mode === 'ad_render') {
      await renderAd(adId);
    } else if (mode === 'reference') {
      await analyzeReference(Number(process.env.REF_ID));
    } else {
      throw new Error(`알 수 없는 MODE: ${mode}`);
    }
  } catch (e: any) {
    console.error(e);
    const stop = e?.name === 'StopError' ? (e.kind as 'user' | 'timeout') : undefined;
    if (contentId) {
      await db.from('contents').update({ status: 'failed', error: `[worker:${mode}] ${stop === 'timeout' ? '자동 정지 — ' : stop === 'user' ? '중지 — ' : ''}${e.message}` }).eq('id', contentId);
      if (mode === 'render' || mode === 'publish') await setStep(contentId, mode, { state: 'failed', finished_at: new Date().toISOString() });
      if (mode === 'render' || mode === 'factory') await failCurrent(String(e.message || e).slice(0, 500), stop);
      // 사람이 중지한 건 실패 알림을 보내지 않음
      if (mode === 'render' && stop !== 'user') await notifySite('step_failed', contentId, 'render', e.message);
      await log(contentId, mode, 'failed', e.message);
    }
    process.exit(stop === 'user' ? 0 : 1);
  }
  process.exit(0); // 감시견 타이머·끊긴 요청이 남아 있어도 바로 종료
}

main();
