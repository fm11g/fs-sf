/**
 * 홈페이지 게시 관문 (v46)
 *   07 SEO 정보글 → 승인 = 홈페이지 「정책자금 정보」(fund-info) 게시. 게시가 성공해야만 승인(다음 단계)
 *   04 랜딩 문구 → 승인하면 오늘의 랜딩(today.html?c=코드)도 게시 (실패해도 승인은 됨 · 경고)
 *   정보글이 게시되면 랜딩도 다시 게시 (랜딩에 정보글 주소가 들어가도록)
 * 켜고 끄기: [설정 › 홈페이지 연동] '정보글 승인 = 홈페이지 게시' (기본 켬 · 연동 설정이 없으면 관문도 없음)
 */
import { call, publishLanding, publishPost, tpfConfig } from './tpf-site';
import { getSettings } from './settings';
import { hydrateEnv } from './secrets';
import { sbAdmin } from './supabase/server';
import type { Settings } from './types';
import { codeForCheck, diagLine, diagnose, CODES } from './site-errors';

export const gateOn = (s: Settings) => tpfConfig(s).api && s.tpf_post_gate !== false;

export type PublishResult = { post?: any; landing?: any; warnings: string[] };

/** 실패 원인 → 바로 고칠 곳 (예전 호출 호환 · 자세한 건 diagnose) */
export const fixHint = (msg: string) => diagLine(diagnose(msg));

/** 정보글(필수) + 랜딩(가능하면) 게시 — 정보글 실패는 throw */
export async function publishPostAndLanding(contentId: string, o: { force?: boolean } = {}): Promise<PublishResult> {
  const out: PublishResult = { warnings: [] };
  out.post = await publishPost(contentId, { force: o.force, sync: true });
  const { data: k } = await sbAdmin().from('contents').select('content_kind').eq('id', contentId).single();
  if ((k?.content_kind || 'briefing') !== 'briefing') { await stamp(contentId, out); return out; } // 팁 · 글만: 랜딩 없음
  try { out.landing = await publishLanding(contentId); } catch (e: any) { out.warnings.push(`오늘의 랜딩: ${diagLine(diagnose(e))}`); }
  await stamp(contentId, out);
  return out;
}

/** 랜딩만 (04 승인 · 수동 버튼) */
export async function publishLandingOnly(contentId: string): Promise<PublishResult> {
  const out: PublishResult = { warnings: [] };
  out.landing = await publishLanding(contentId);
  await stamp(contentId, out);
  return out;
}

async function stamp(contentId: string, out: PublishResult) {
  const db = sbAdmin();
  const { data } = await db.from('contents').select('site_post').eq('id', contentId).single();
  if (data?.site_post) await db.from('contents').update({ site_post: { ...data.site_post, last_warnings: out.warnings } }).eq('id', contentId);
}

/** 단계 관문 — settle(자동·AI 승인)과 decide(사람 승인)에서 호출 */
export async function gateStep(step: string, contentId: string, s?: Settings): Promise<{ ok: boolean; msg: string; warnings: string[]; result?: PublishResult }> {
  if (step !== 'post' && step !== 'landing') return { ok: true, msg: '', warnings: [] };
  await hydrateEnv();
  const set = s || (await getSettings());
  if (!gateOn(set)) return { ok: true, msg: '', warnings: [] };
  if (step === 'landing') {
    try {
      const r = await publishLandingOnly(contentId);
      return { ok: true, msg: `홈페이지 오늘의 랜딩 게시: ${r.landing?.url || ''}`, warnings: [], result: r };
    } catch (e: any) {
      return { ok: true, msg: '', warnings: [`홈페이지 오늘의 랜딩 게시 실패(승인은 됨 · 정보글 승인 때 다시 시도): ${diagLine(diagnose(e))}`] };
    }
  }
  try {
    const r = await publishPostAndLanding(contentId);
    return { ok: true, msg: `홈페이지 「정책자금 정보」 게시${r.post?.skipped ? '(기존 글 유지)' : r.post?.updated ? '(갱신)' : ''}: ${r.post?.url || ''}`, warnings: r.warnings, result: r };
  } catch (e: any) {
    const d = diagnose(e);
    return { ok: false, msg: `홈페이지 「정책자금 정보」에 게시해야 다음 단계로 넘어갑니다 — ${diagLine(d)} (작업 화면 [🌐 홈페이지 게시]에서 해결 순서 확인)`, warnings: [] };
  }
}

/** 연결 점검: 공장 설정 + 관리자 health */
export async function checkConnection() {
  await hydrateEnv(true);
  const s = await getSettings();
  const cfg = tpfConfig(s);
  type Row = { key: string; label: string; ok: boolean; msg: string; fix?: string; code?: string; steps?: string[]; title?: string };
  const checks: Row[] = [
    { key: 'site', label: '홈페이지 주소 (공장 설정)', ok: !!cfg.site, msg: cfg.site || '비어 있음', fix: cfg.site ? undefined : '[설정 › 홈페이지 연동] 홈페이지 주소 https://todaypolicyfund.co.kr' },
    { key: 'admin', label: '홈페이지 관리자 주소 (공장 설정)', ok: /^https:\/\//.test(cfg.admin), msg: cfg.admin || '비어 있음' },
    { key: 'tkey', label: 'TPF_ADMIN_KEY (공장 연결·키)', ok: cfg.key.length >= 16, msg: cfg.key ? `${cfg.key.length}자` : '비어 있음' },
    { key: 'gate', label: '정보글 승인 = 홈페이지 게시', ok: true, msg: s.tpf_post_gate === false ? '꺼짐 (게시 없이 승인됨)' : '켜짐' },
  ];
  let admin: any = null;
  if (checks[1].ok && checks[2].ok) {
    try {
      admin = await call(s, '/api/integration/health');
      for (const c of admin.checks || []) checks.push({ ...c, label: `관리자 · ${c.label}` });
    } catch (e: any) {
      const d = diagnose(e);
      checks.push({ key: 'reach', label: '관리자 응답 · 연동 키', ok: false, msg: d.raw || e.message, code: d.code, title: d.title, steps: d.steps });
    }
  }
  // 실패 항목마다 오류 코드 · 해결 순서
  for (const c of checks) {
    if (c.ok || c.code) continue;
    const code = codeForCheck(c.key, c.msg);
    const info = CODES[code];
    if (info) { c.code = code; c.title = info.title; c.steps = c.fix ? [c.fix, ...info.steps.filter((x) => x !== c.fix)] : info.steps; }
  }
  const ok = checks.every((c) => c.ok || ['db', 'pages', 'gate'].includes(c.key));
  const first = checks.find((c) => !c.ok && !['db', 'pages', 'gate'].includes(c.key));
  return { ok, site: cfg.site, admin: cfg.admin, repo: admin?.repo || null, checks, first: first ? { code: first.code, title: first.title, steps: first.steps } : null };
}
