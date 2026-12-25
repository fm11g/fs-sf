import { sbAdmin } from './supabase/server';
import { ask } from './llm';
import { getSettings } from './settings';
import { hydrateEnv } from './secrets';
import { logUsage } from './usage';
import { dbHint, type AdAuto } from './ads';
import { rewriteScript } from './ad-script';
import { makeAdClip } from '@/worker/video/ad-flow';
import { cleanSpec, type AdSpec } from '@/worker/video/ad-core';

const load = async (id: string) => { const { data, error } = await sbAdmin().from('ad_projects').select('*').eq('id', id).single(); if (error || !data) throw new Error(dbHint(error?.message || '광고 없음')); return data as any; };
const save = async (id: string, spec: AdSpec) => { const { error } = await sbAdmin().from('ad_projects').update({ spec }).eq('id', id); if (error) throw new Error(error.message); };
const abs = (u: string) => (u.startsWith('/') ? `${String(process.env.SITE_URL || '').replace(/\/$/, '')}${u}` : u);

/** 자동 1단계: 대본 (참고 대본 또는 설명으로) */
export async function autoScript(id: string, by: string) {
  await hydrateEnv(true);
  const row = await load(id), a = row.auto as AdAuto;
  if (a.script === 'ref' && !row.ref_script?.text) throw new Error('참고 대본이 없습니다');
  const r = await rewriteScript(id, a.script === 'ref' ? String(row.ref_script?.text || '') : '', by, a.brief || '');
  await save(id, r.spec);
  return { held: r.checks };
}

/** 장면마다 만들 영상을 정함. 참고 사진이 있으면 어울리는 장면에 배정해 그 사진이 움직이게 */
export async function planFlow(spec: AdSpec, mode: 'all' | 'empty', o: { id: string; by: string }): Promise<AdSpec> {
  const todo = spec.scenes.filter((s) => s.type === 'media' && (mode === 'all' || !s.media?.url));
  if (!todo.length) return spec;
  const s = await getSettings(), refs = spec.refs;
  let plan: any[] = [];
  try {
    const r = await ask<any>({
      system: '당신은 한국 중소기업 대상 광고의 영상 감독입니다. 대사와 참고 사진을 보고 장면마다 AI 영상 모델에 넘길 화면 묘사를 영어로 씁니다. 뉴스 스튜디오 · 앵커 · 정부기관 건물 · 로고 · 유명인 · 화면 속 글자는 넣지 않습니다.',
      images: refs.map((x) => abs(x.url)).filter((u) => /^https:/.test(u)),
      prompt: `## 영상으로 만들 장면
${todo.map((x) => `${x.id}: 대사 "${x.narration}" / 자막바 "${x.low || ''}"`).join('\n')}

## 전체 대사
${spec.scenes.map((x) => x.narration).join(' ')}

## 참고 사진 (첨부 이미지, 0번부터 순서대로)
${refs.length ? refs.map((x, i) => `${i}번: ${x.name || '이름 없음'} (${x.role === 'start' ? '이 사진이 그대로 움직이게' : '분위기만 참고'})`).join('\n') : '없음'}

## 할 일
- 장면마다 visual 을 영어 1~2문장으로: 장소, 인물, 하는 일, 빛. 이 대사를 눈으로 이해시키는 구체적인 장면. 장면끼리 장소나 구도가 겹치지 않게.
- 참고 사진은 올린 순서와 내용을 보고 어울리는 장면에 배정(ref 번호). 사진마다 최소 한 장면에 쓰고, 장면이 모자라면 앞 번호부터. 맞는 사진이 없으면 ref 는 -1.
- 사진을 배정한 장면의 visual 은 그 사진 속 사람과 사물이 어떻게 움직이는지 씁니다.
JSON: { "scenes": [{ "id": "", "visual": "", "ref": -1 }] }`,
      maxTokens: 4000, chain: (s as any).llm_chain, task: 'ad_flow', meta: { refTable: 'ad_projects', refId: o.id, by: o.by },
    });
    plan = Array.isArray(r.data.scenes) ? r.data.scenes : [];
  } catch (e) { console.warn('영상 계획 실패 — 대사로 직접 만듦', e); }
  todo.forEach((x, i) => {
    const p = plan.find((y) => y.id === x.id), n = p ? Number(p.ref) : i < refs.length ? i : -1, ref = refs[n];
    x.flow = { status: 'queued', visual: String(p?.visual || '').slice(0, 900), image: ref?.url || '', role: ref?.role || 'start' };
  });
  return spec;
}
/** 자동 2단계: 영상 계획 저장 (생성은 렌더 워커) */
export async function autoPlan(id: string, by: string) {
  await hydrateEnv(true);
  const row = await load(id), spec = await planFlow(cleanSpec(row.spec), (row.auto as AdAuto)?.video === 'empty' ? 'empty' : 'all', { id, by });
  await save(id, spec);
  return { queued: spec.scenes.filter((s) => s.flow?.status === 'queued').length };
}

/** 편집기에서 장면 하나 바로 만들기 (1~4분). 결과는 보관함에도 남음 */
export async function clipNow(id: string, sceneId: string, by: string) {
  await hydrateEnv(true);
  const key = String(process.env.GEMINI_API_KEY || '');
  if (key.length < 10) throw new Error('AI 영상용 Gemini 키가 없습니다 → [연결 · 키] > GEMINI_API_KEY');
  const spec = cleanSpec((await load(id)).spec), sc = spec.scenes.find((s) => s.id === sceneId);
  if (!sc) throw new Error('장면을 찾을 수 없습니다. 저장된 뒤 다시 눌러 주세요');
  const S: any = await getSettings(), log = (r: any) => logUsage([{ kind: 'video', platform: 'gemini', unit: '초', ...r }], { task: 'flow_video', refTable: 'ad_projects', refId: id, by });
  let c; try { c = await makeAdClip(sc, S, key, String(process.env.SITE_URL || '')); } catch (e: any) { await log({ model: S.flow_model || 'gemini-omni-1.2-flash', units: 0, ok: false, error: e.message }); throw e; }
  const db = sbAdmin(), path = `ads/library/flow-${Date.now().toString(36)}-${sceneId}.mp4`, up = await db.storage.from('media').upload(path, c.buf, { contentType: c.mime });
  if (up.error) throw new Error(`저장 실패: ${up.error.message}`);
  const url = db.storage.from('media').getPublicUrl(path).data.publicUrl, name = `AI 영상 ${sc.low || sc.narration.slice(0, 20)}`;
  await db.from('ad_media').insert({ kind: 'video', path, url, name, note: sc.flow?.visual.slice(0, 300) || null, mime: c.mime, size: c.buf.length, duration: c.duration, created_by: by });
  await log({ model: c.model, units: c.duration || 8, ms: c.ms });
  return { media: { url, kind: 'video' as const, name, duration: c.duration, ai: true } };
}
