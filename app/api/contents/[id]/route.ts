import { BRIEFING_BEATS, LAYOUT_ROLE, NEWS_ROLES, beatOf } from '@/lib/motion-guide';
import { NextRequest, NextResponse } from 'next/server';
import { validOrder } from '@/lib/motion-guide';
import { guard } from '@/lib/auth';
import { can, canStep, visibleSteps } from '@/lib/perms';
import { sbAdmin } from '@/lib/supabase/server';
import { ensureSteps, onEdited, syncCurrent } from '@/lib/pipeline';
import { STEP_DEFS, STEP_KEYS, type StepKey } from '@/lib/steps';
import { reapStale } from '@/lib/stop';
import { limitsOf } from '@/lib/limits';
import { outroOf } from '@/lib/outro';
import { getSettings } from '@/lib/settings';

import { applyKind } from '@/lib/content-kind';
export const dynamic = 'force-dynamic';

const OUTPUT_FIELDS = ['research', 'plan', 'script', 'offer', 'design', 'copy', 'post'];
const OTHER = ['topic', 'bgm_id', 'style_key', 'script_samples'];

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board');
  if (g.deny) return g.deny;
  const db = sbAdmin();
  await reapStale().catch(() => {}); // 응답 없는 작업 자동 정지
  const steps = await ensureSteps(params.id);
  const sv: any = await getSettings().catch(() => ({}));
  const limits = limitsOf(sv); // 작업대의 자동 정지 카운트다운용
  // 미리보기(작업대 · 편집기)도 렌더와 같은 엔딩 카드 · BGM 음량을 쓰게
  const preview = { outro: outroOf(sv), bgm_volume: sv.bgm_volume ?? null, brand: sv.brand || '오늘의 정책자금', site_gate: !!String(sv.tpf_admin_url || '').trim() && sv.tpf_post_gate !== false, site: { url: String(sv.tpf_site_url || '').replace(/\/+$/, ''), slug_mode: sv.tpf_slug_mode || 'number', lp_suffix: sv.tpf_lp_suffix ?? '-apply' } };
  const [{ data: content }, { data: variant }, { data: jobs }, { data: exemplars }] = await Promise.all([
    db.from('contents').select('*').eq('id', params.id).single(),
    db.from('landing_variants').select('*, landing_templates(slots)').eq('content_id', params.id).maybeSingle(),
    db.from('jobs').select('*').eq('content_id', params.id).order('created_at', { ascending: false }).limit(40),
    db.from('exemplars').select('id, step, kind, score, tags, note, used_in, created_at').eq('content_id', params.id).order('created_at', { ascending: false }),
  ]);
  // 공정에서 빠진 단계(예: 04 이벤트·오퍼)에 멈춰 있던 콘텐츠 → 첫 미승인 단계로 바로잡음
  if (content && content.current_step && content.current_step !== 'done' && !(STEP_KEYS as string[]).includes(content.current_step)) {
    try { content.current_step = await syncCurrent(params.id); } catch { /* 무시 */ }
  }
  if (g.me.role === 'staff' && content) {
    // 직원: 권한 블록에 있는 단계의 산출물만 (나머지 필드는 아예 빼고 보냄)
    const keys = new Set(visibleSteps(g.me).map((d) => d.key) as string[]);
    const c: any = { id: content.id, slug: content.slug, topic: content.topic, status: content.status, created_at: content.created_at, reference_id: content.reference_id, style_key: content.style_key, script_samples: content.script_samples, error: null };
    for (const d of STEP_DEFS) if (keys.has(d.key) && d.field) c[d.field] = (content as any)[d.field];
    if (keys.has('render') || keys.has('publish') || can(g.me, 'editor')) Object.assign(c, { audio: content.audio, video_url: content.video_url, thumbnail_url: content.thumbnail_url, images: content.images, bgm_id: content.bgm_id });
    if (keys.has('publish')) Object.assign(c, { youtube_id: content.youtube_id, instagram_id: content.instagram_id, published_at: content.published_at });
    if (can(g.me, 'editor')) { c.design = content.design; c.script = content.script; }
    c.current_step = keys.has(content.current_step) ? content.current_step : null;
    return NextResponse.json({
      content: c, variant: keys.has('landing') ? variant : null,
      steps: Object.fromEntries(Object.entries(steps).filter(([k]) => keys.has(k))),
      jobs: (jobs || []).filter((j: any) => keys.has(j.step) || (j.step === 'voice' && keys.has('render'))),
      exemplars: (exemplars || []).filter((x: any) => keys.has(x.step)),
      me: { role: 'staff', perms: g.me.perms }, limits, preview,
    });
  }
  return NextResponse.json({ content, variant, steps, jobs, exemplars: exemplars || [], me: { role: g.me.role }, limits, preview });
}

/** 산출물 직접 수정 → 해당 단계는 '검수 대기', 하위 단계는 '재작업 필요' */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'board');
  if (g.deny) return g.deny;
  const body = await req.json();
  // 필드별 권한: 산출물 = 그 단계 작업 권한 · 영상 편집(edit) = 편집기 또는 디자인 작업 · BGM = 렌더 작업 · 주제 = 현황판 작업
  const need: Record<string, () => boolean> = {
    topic: () => can(g.me, 'board', 'work'),
    bgm_id: () => canStep(g.me, 'render', 'work'),
    landing_values: () => canStep(g.me, 'landing', 'work'),
    video_edit: () => can(g.me, 'editor', 'work') || canStep(g.me, 'design', 'work'),
    style_key: () => can(g.me, 'editor', 'work') || canStep(g.me, 'design', 'work'),
    script_samples: () => canStep(g.me, 'script', 'work'),
    content_kind: () => can(g.me, 'board', 'work'),
    flow_order: () => canStep(g.me, 'plan', 'work') || can(g.me, 'board', 'work'),
  };
  for (const k of Object.keys(body)) {
    const d = STEP_DEFS.find((x) => x.field === k);
    const ok = need[k] ? need[k]() : d ? canStep(g.me, d.key, 'work') : true;
    if (!ok) return NextResponse.json({ error: `'${d?.label || k}' 수정 권한이 없습니다` }, { status: 403 });
  }
  const db = sbAdmin();
  const edited: StepKey[] = [];
  // 영상 편집기: 디자인(색·폰트·위치·크기·자막 문구)을 바꾸고 렌더만 다시 하게 표시 (디자인 승인은 유지)
  if (body.video_edit?.design) {
    const { data: cur } = await db.from('contents').select('design, script, slug').eq('id', params.id).single();
    const design = { ...(cur?.design || {}), ...body.video_edit.design, edited_at: new Date().toISOString(), edited_by: g.me.email };
    // 장면 순서를 다음 대사의 기본 순서로 저장 (대사의 뉴스 role 순서, role 이 없으면 레이아웃에서 역산)
    let learned: string[] | null = null;
    if (body.video_edit.learn_order && Array.isArray(design.scene_order)) {
      const roleOf = (id: string) => {
        const sc = (cur?.script?.scenes || []).find((x: any) => x.id === id);
        const lay = (design.scenes || []).find((x: any) => x.id === id)?.layout;
        if (beatOf(sc?.beat)) return sc.beat;
        const role = NEWS_ROLES.includes(sc?.role) ? sc.role : LAYOUT_ROLE[lay];
        return BRIEFING_BEATS.find((b) => b.role === role)?.key || null;
      };
      const order = design.scene_order.map(roleOf).filter((r: any, i: number, a: any[]) => r && a.indexOf(r) === i) as string[];
      if (order.length >= 5 && order[0] === 'hook' && order[order.length - 1] === 'check') {
        const { data: sv } = await db.from('settings').select('value').eq('id', 1).single();
        const v: any = sv?.value || {};
        const hist = [{ order, at: new Date().toISOString(), by: g.me.name || g.me.email, from: cur?.slug }, ...(v.news_flow_history || [])].slice(0, 20);
        await db.from('settings').update({ value: { ...v, news_flow_order: order, news_flow_history: hist } }).eq('id', 1);
        learned = order;
      }
    }
    const { error } = await db.from('contents').update({ design }).eq('id', params.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const { data: r } = await db.from('steps').select('state').eq('content_id', params.id).eq('step', 'render').maybeSingle();
    if (r && r.state !== 'pending' && r.state !== 'running') await db.from('steps').update({ state: 'stale', decision_note: '영상 편집기에서 수정됨 — 다시 렌더하세요' }).eq('content_id', params.id).eq('step', 'render');
    await db.from('jobs').insert({ content_id: params.id, step: 'editor', status: 'done', message: `영상 편집 저장 (${g.me.name || g.me.email})${learned ? ` · 장면 순서를 기본으로: ${learned.join('→')}` : ''}` });
    return NextResponse.json({ ok: true, edited: ['editor'], learned_order: learned });
  }
  if (body.content_kind) {
    // 유형 바꾸기: 생략 단계 표시 · 되돌리기 (조사부터 다시 하려면 조사 [다시 생성])
    try {
      const kind = await applyKind(params.id, body.content_kind);
      return NextResponse.json({ ok: true, kind });
    } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
  }
  if (body.landing_values) {
    await db.from('landing_variants').update({ values: body.landing_values }).eq('content_id', params.id);
    edited.push('landing');
  }
  // 이 콘텐츠의 영상 장면 구성 (작업대 › 02 기획) — editorial.flow_order 에 저장 (null = 설정 따름)
  if ('flow_order' in body) {
    const { data: cur } = await db.from('contents').select('*').eq('id', params.id).single();
    const fo = body.flow_order;
    if (fo != null && !validOrder(fo, cur?.content_kind)) return NextResponse.json({ error: '장면 구성이 올바르지 않습니다 (첫·마지막 장면 고정 · 최소 5장면)' }, { status: 400 });
    const ed = { ...(cur?.editorial || {}) };
    if (fo == null) delete ed.flow_order; else ed.flow_order = fo;
    const { error: fe } = await db.from('contents').update({ editorial: ed }).eq('id', params.id);
    if (fe) return NextResponse.json({ error: `구성 저장 실패: ${fe.message}` }, { status: 500 });
    if (Object.keys(body).length === 1) return NextResponse.json({ ok: true, editorial: ed });
  }
  const patch: Record<string, any> = Object.fromEntries(Object.entries(body).filter(([k]) => OUTPUT_FIELDS.includes(k) || OTHER.includes(k)));
  // 대사에서 장면을 빼거나 더하면 영상 편집기(디자인) 장면 목록도 맞춤 — 뺀 장면은 지우고, 새 장면은 기본 카드로
  if (body.script?.scenes && !body.design) {
    const { data: cur } = await db.from('contents').select('design').eq('id', params.id).single();
    const d: any = cur?.design;
    if (d?.scenes) {
      const ids: string[] = body.script.scenes.map((x: any) => x.id);
      const ROLE: Record<string, string> = { breaking: 'breaking', stat: 'stat', points: 'list', compare: 'compare', quote: 'quote', document: 'document', timeline: 'timeline', apply: 'cta', article: 'headline', footage: 'footage' };
      const had = new Set(d.scenes.map((x: any) => x.id));
      const changed = d.scenes.some((x: any) => !ids.includes(x.id)) || ids.some((id) => !had.has(id));
      if (changed) {
        const scenes = ids.map((id) => d.scenes.find((x: any) => x.id === id) || (() => {
          const sc = body.script.scenes.find((x: any) => x.id === id) || {};
          return { id, layout: ROLE[sc.role] || 'quote', motion: 'pop', headline: sc.on_screen?.headline || sc.captions?.[0] || '', ...(sc.on_screen?.kicker ? { kicker: sc.on_screen.kicker } : {}) };
        })());
        const scene_order = Array.isArray(d.scene_order) ? [...d.scene_order.filter((x: string) => ids.includes(x)), ...ids.filter((x) => !d.scene_order.includes(x))] : d.scene_order;
        patch.design = { ...d, scenes, ...(scene_order ? { scene_order } : {}) };
      }
    }
  }
  if (Object.keys(patch).length) {
    const { error } = await db.from('contents').update(patch).eq('id', params.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    for (const k of Object.keys(patch).filter((k) => k in body)) {
      const d = STEP_DEFS.find((x) => x.field === k);
      if (d && OUTPUT_FIELDS.includes(k)) edited.push(d.key);
    }
  }
  for (const s of edited) await onEdited(s, params.id);
  return NextResponse.json({ ok: true, edited });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await guard(req, 'delete');
  if (g.deny) return g.deny;
  await sbAdmin().from('contents').delete().eq('id', params.id);
  return NextResponse.json({ ok: true });
}
