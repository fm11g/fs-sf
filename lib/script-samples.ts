/**
 * 참고 대사 샘플 (서버)
 *  저장해 둔 좋은 대사를 03 대사 단계 프롬프트에 넣어 말투 · 문장 길이 · 리듬 · 훅 · 마무리를 그대로 따르게 함.
 *  콘텐츠에 고른 샘플(contents.script_samples)이 있으면 그것, 없으면 '기본 적용' 샘플(최대 3개).
 *  사실 · 숫자 · 기관은 여전히 조사 산출물 기준 — 샘플 문장을 그대로 베끼지 않음.
 */
import { sbAdmin } from './supabase/server';

export type ScriptSample = {
  id: number; title: string; body: string; note: string | null; tags: string[]; source_url: string | null;
  is_default: boolean; active: boolean; used_count: number; last_used_at: string | null; created_by: string | null; created_at: string; updated_at: string;
};

export async function listSamples(o: { all?: boolean } = {}) {
  let q = sbAdmin().from('script_samples').select('*').order('is_default', { ascending: false }).order('updated_at', { ascending: false }).limit(300);
  if (!o.all) q = q.eq('active', true);
  const { data, error } = await q;
  if (error) throw new Error(`${error.message} (019 마이그레이션 실행 여부 확인)`);
  return (data || []) as ScriptSample[];
}

export async function saveSample(b: any, by: string) {
  const row: any = {
    title: String(b.title || '').trim().slice(0, 80),
    body: String(b.body || '').replace(/\r\n/g, '\n').trim().slice(0, 4000),
    note: String(b.note || '').trim().slice(0, 600) || null,
    tags: (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(/[,#\n]/)).map((t: any) => String(t).trim()).filter(Boolean).slice(0, 10),
    source_url: /^https?:\/\//.test(String(b.source_url || '')) ? String(b.source_url).slice(0, 400) : null,
    is_default: !!b.is_default, active: b.active !== false, updated_at: new Date().toISOString(),
  };
  if (!row.title) throw new Error('제목을 입력하세요');
  if (row.body.length < 20) throw new Error('대사를 20자 이상 넣어 주세요');
  const db = sbAdmin();
  const { data, error } = b.id
    ? await db.from('script_samples').update(row).eq('id', Number(b.id)).select('*').single()
    : await db.from('script_samples').insert({ ...row, created_by: by }).select('*').single();
  if (error) throw new Error(error.message);
  return data as ScriptSample;
}

export async function deleteSample(id: number) {
  const { error } = await sbAdmin().from('script_samples').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/** 이 콘텐츠에 쓸 샘플: 고른 것 → 없으면 기본 적용(최대 3) */
export async function samplesFor(c: { script_samples?: number[] | null }) {
  const db = sbAdmin();
  const ids = (c.script_samples || []).map(Number).filter(Boolean);
  if (ids.length) {
    const { data } = await db.from('script_samples').select('*').in('id', ids);
    return ids.map((id) => (data || []).find((x: any) => x.id === id)).filter(Boolean) as ScriptSample[];
  }
  const { data } = await db.from('script_samples').select('*').eq('active', true).eq('is_default', true).order('updated_at', { ascending: false }).limit(3);
  return (data || []) as ScriptSample[];
}

/** 대사 프롬프트에 붙일 블록 */
export function sampleBlock(list: ScriptSample[]) {
  if (!list.length) return '';
  return `\n\n## 참고 대사 샘플 (운영자가 고른 좋은 대사 — 가장 중요한 스타일 기준)
아래 샘플의 말투 · 문장 길이 · 리듬 · 첫 문장 훅 · 장면 전환 · 마지막 행동 유도 방식을 그대로 따라 쓰세요. 앵커 브리핑체 규칙보다 샘플의 말투가 우선입니다.
단, 샘플 문장을 그대로 베끼지 말고, 숫자 · 날짜 · 기관 · 조건은 반드시 위 조사 산출물 기준으로 씁니다. _ai.opinion 에 어느 샘플의 어떤 점을 따랐는지 한 줄로 적으세요.
${list.map((x, i) => `\n### 샘플 ${i + 1}: ${x.title}${x.tags?.length ? ` [${x.tags.join(', ')}]` : ''}${x.note ? `\n따라 할 점: ${x.note}` : ''}\n"""\n${x.body}\n"""`).join('\n')}`;
}

export async function markSamplesUsed(ids: number[]) {
  if (!ids.length) return;
  const db = sbAdmin();
  const { data } = await db.from('script_samples').select('id, used_count').in('id', ids);
  const now = new Date().toISOString();
  await Promise.all((data || []).map((x: any) => db.from('script_samples').update({ used_count: (x.used_count || 0) + 1, last_used_at: now }).eq('id', x.id)));
}
