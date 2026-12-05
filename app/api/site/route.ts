import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { sbAdmin } from '@/lib/supabase/server';
import { hydrateEnv } from '@/lib/secrets';
import { previewPost, siteSync, syncLeads, tpfConfig } from '@/lib/tpf-site';
import { pushMetrics } from '@/lib/performance';
import { slugsOf, toSlug } from '@/lib/site-slug';
import { diagnose } from '@/lib/site-errors';
import { oauthOrigin } from '@/lib/youtube';
import { call } from '@/lib/tpf-site';
import { checkConnection, publishLandingOnly, publishPostAndLanding } from '@/lib/site-gate';
import { BASE_STYLE, generateImage, hasKey, makeAiImage, modelFor, type ImageProvider } from '@/lib/image-gen';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // AI 이미지 생성 포함

/** 홈페이지 연동 상태 */
export async function GET(req: NextRequest) {
  const g = await guard(req);
  if (g.deny) return g.deny;
  await hydrateEnv();
  const s = await getSettings();
  const c = tpfConfig(s);
  return NextResponse.json({ site: c.site, admin: c.admin, links: c.links, api: c.api, key: c.key ? `${c.key.slice(0, 3)}…(${c.key.length}자)` : '', image_keys: { openai: hasKey('openai'), gemini: hasKey('gemini'), pexels: !!process.env.PEXELS_API_KEY, unsplash: !!process.env.UNSPLASH_ACCESS_KEY } });
}

/**
 * { action: 'sync', contentId, force? }  업로드된 숏폼 → 홈페이지 정보글 발행(force 면 다시 씀) + 숏폼 등록
 * { action: 'preview', contentId }        정보글 발행 전 미리보기 (사이트 디자인 그대로 HTML + 대표 이미지)
 * { action: 'image', contentId, prompt?, provider?, model? }  대표 이미지 다시 만들기 (저장 · 이후 미리보기·발행에 사용)
 * { action: 'image_test', provider, model?, prompt? }  설정 화면 시험 생성 (저장 안 함 · data URL)
 * { action: 'leads' }                     홈페이지 신청(DB) 수 지금 받아오기
 * { action: 'test' }                      연결 확인 (신청 수 조회 1회)
 * { action: 'metrics' }                   DB 수 받아오기 + 홈페이지 관리자에 콘텐츠별 조회·공유·구독·점수 보내기
 */
export async function POST(req: NextRequest) {
  const g = await guard(req, undefined, 'work');
  if (g.deny) return g.deny;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === 'sync') {
      if (!b.contentId) return NextResponse.json({ error: 'contentId 필요' }, { status: 400 });
      return NextResponse.json(await siteSync(String(b.contentId), { force: !!b.force }));
    }
    if (b.action === 'preview') {
      if (!b.contentId) return NextResponse.json({ error: 'contentId 필요' }, { status: 400 });
      return NextResponse.json(await previewPost(String(b.contentId)));
    }
    if (b.action === 'check') return NextResponse.json(await checkConnection());
    if (b.action === 'lead_hook' || b.action === 'lead_hook_get' || b.action === 'lead_test') {
      // 새 신청 즉시 알림: 홈페이지 Supabase 트리거(sql/08)가 부를 공장 주소를 관리자에 저장 · 시험
      await hydrateEnv();
      const s = await getSettings();
      try {
        if (b.action === 'lead_hook_get') return NextResponse.json(await call(s, '/api/integration/lead-hook'));
        if (b.action === 'lead_test') return NextResponse.json(await call(s, '/api/integration/lead-hook', { method: 'POST', body: { test: true } }));
        const url = `${oauthOrigin(req.nextUrl.origin)}/api/hooks/lead`;
        return NextResponse.json(await call(s, '/api/integration/lead-hook', { method: 'POST', body: { url, enabled: b.enabled !== false } }));
      } catch (e: any) {
        const d = diagnose(e);
        const needSql = /NOT_READY|sql\/08/.test(String(e.message));
        return NextResponse.json({ error: needSql ? '홈페이지 Supabase 에 sql/08_lead_notify.sql 을 먼저 실행하세요 (사이트 관리자 묶음 안)' : e.message, diag: needSql ? null : d }, { status: 502 });
      }
    }
    if (b.action === 'slugs') {
      // 작업 화면에서 정한 세부 주소 저장 (빈 값 = AI 주소로 되돌림) → 다음 게시부터 적용
      if (!b.contentId) return NextResponse.json({ error: 'contentId 필요' }, { status: 400 });
      const db = sbAdmin();
      const { data: c } = await db.from('contents').select('post').eq('id', b.contentId).single();
      if (!c?.post) return NextResponse.json({ error: '정보글 산출물이 없습니다' }, { status: 400 });
      const post: any = { ...c.post };
      for (const [k, v] of [['site_slug', b.post], ['site_lp_slug', b.lp]] as const) {
        if (v === undefined) continue;
        const raw = String(v || '').trim();
        if (!raw) { delete post[k]; continue; }
        const sl = toSlug(raw);
        if (!sl) return NextResponse.json({ error: `'${raw}' 는 주소로 쓸 수 없습니다 — 영문 소문자·숫자·하이픈 3~60자, 사이트 고정 페이지 이름 제외` }, { status: 400 });
        post[k] = sl;
      }
      const s = await getSettings();
      const sl = slugsOf({ post }, s);
      if (sl.post && sl.lp && sl.post === sl.lp) return NextResponse.json({ error: '정보글과 랜딩 주소가 같습니다' }, { status: 400 });
      await db.from('contents').update({ post }).eq('id', b.contentId);
      return NextResponse.json({ ok: true, slugs: sl });
    }
    if (b.action === 'publish') {
      // 작업 화면 [홈페이지 게시] — what: post(정보글+랜딩) | landing(랜딩만)
      if (!b.contentId) return NextResponse.json({ error: 'contentId 필요' }, { status: 400 });
      await hydrateEnv();
      try {
        const r = b.what === 'landing' ? await publishLandingOnly(String(b.contentId)) : await publishPostAndLanding(String(b.contentId), { force: !!b.force });
        return NextResponse.json({ ok: true, ...r });
      } catch (e: any) {
        const d = diagnose(e);
        return NextResponse.json({ error: e.message, fix: d.steps[0], diag: d }, { status: 502 });
      }
    }
    if (b.action === 'image') {
      if (!b.contentId) return NextResponse.json({ error: 'contentId 필요' }, { status: 400 });
      await hydrateEnv();
      const s = await getSettings();
      const prov = b.provider === 'openai' || b.provider === 'gemini' ? (b.provider as ImageProvider) : undefined;
      const ai = await makeAiImage(String(b.contentId), s, { prompt: b.prompt ? String(b.prompt).slice(0, 1200) : undefined, provider: prov, model: b.model ? String(b.model) : undefined });
      return NextResponse.json({ ok: true, ai });
    }
    if (b.action === 'image_test') {
      await hydrateEnv();
      const s = await getSettings();
      const prov: ImageProvider = b.provider === 'openai' ? 'openai' : 'gemini';
      if (!hasKey(prov)) return NextResponse.json({ error: prov === 'openai' ? 'OPENAI_API_KEY 가 없습니다 ([연결·키 > AI])' : 'GEMINI_API_KEY 가 없습니다 ([연결·키 > 오늘의 정책자금 사이트])' }, { status: 400 });
      const scene = String(b.prompt || 'A small Korean manufacturing workshop with neat machines and stacked product boxes, morning light through windows.').slice(0, 1200);
      const t = Date.now();
      const g = await generateImage({ prompt: `${scene}\n\n${BASE_STYLE}${s.image_style ? `\n\nAdditional style: ${s.image_style}` : ''}`, provider: prov, model: String(b.model || modelFor(s, prov)), quality: s.image_quality });
      return NextResponse.json({ ok: true, model: g.model, ms: Date.now() - t, kb: Math.round(g.buf.length / 1024), image: `data:${g.mime};base64,${g.buf.toString('base64')}` });
    }
    if (b.action === 'leads' || b.action === 'test') {
      const r = await syncLeads(b.action === 'test' ? { days: 7 } : {});
      return NextResponse.json({ ok: r.ok, updated: r.updated, codes: r.map.size, total: (r as any).total ?? null, untracked: (r as any).untracked && typeof (r as any).untracked === 'object' ? Object.values((r as any).untracked as Record<string, number>).reduce((a, b) => a + Number(b || 0), 0) : null, warning: (r as any).warning });
    }
    if (b.action === 'metrics') {
      // DB 수 받아오기 → 홈페이지 관리자에 조회·공유·구독·점수 보내기
      const l = await syncLeads();
      const m = await pushMetrics();
      return NextResponse.json({ ok: l.ok && m.ok, leads_updated: l.updated, sent: m.sent, total: (m as any).total ?? 0, warning: (l as any).warning || (m as any).warning });
    }
    return NextResponse.json({ error: 'action 확인' }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
