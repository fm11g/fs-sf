import { ask, type AskResult } from './llm';
import { skillText } from './skills';
import type { Settings } from './types';

/**
 * 대사 다듬기 (v65) — 초안을 쓴 뒤, 작가 스킬 기준으로 소리 내어 읽듯 한 번 더 고침.
 * 사실은 못 바꿈: 초안에 없던 숫자가 생기거나 길이가 크게 달라진 장면은 초안을 그대로 둠.
 */
const charsNoSpace = (s: string) => (s || '').replace(/\s/g, '').length;
const nums = (t: string) => (t.match(/\d[\d,.]*/g) || []).map((x) => x.replace(/[,.]+$/, '').replace(/,/g, ''));
const VOICE: Record<string, string> = {
  briefing: '뉴스처럼 단정한 "~습니다" 유지. 보도자료 읽는 느낌만 없앰',
  tip: '현장을 잘 아는 사람이 알려 주는 말투 ("~예요 · ~거든요 · ~습니다"를 섞음)',
  info: '헷갈리는 것을 풀어 주는 차분한 말투 ("~예요 · ~습니다"를 섞음). 신청 권유 금지',
  review: '사례 속 대표님의 1인칭. 새 사건 · 감정을 더하지 않음',
};

export function mergePolish(scenes: any[], got: any[], range: { lo: number; hi: number }): { scenes: any[]; changed: { id: string; before: string; after: string }[] } {
  const all = new Set(scenes.flatMap((x) => nums(String(x.narration || ''))));
  const by = new Map((Array.isArray(got) ? got : []).map((x: any) => [String(x?.id), x]));
  const changed: { id: string; before: string; after: string }[] = [];
  const next = scenes.map((x) => {
    const g: any = by.get(String(x.id)); const before = String(x.narration || ''); const after = String(g?.narration || '').trim();
    if (!after || after === before) return x;
    const own = nums(before); const mine = nums(after);
    // 새 숫자 금지 · 이 장면의 숫자를 빠뜨리는 것도 금지
    if (mine.some((n) => !all.has(n)) || own.some((n) => !mine.includes(n))) return x;
    const a = charsNoSpace(after), b = Math.max(1, charsNoSpace(before));
    if (a > b * 1.5 + 6 || a < b * 0.5) return x;
    changed.push({ id: x.id, before, after });
    const cap = String(g?.caption || '').trim();
    const capOk = cap && cap.length <= 20 && nums(cap).every((n) => all.has(n));
    return { ...x, narration: after, captions: capOk ? [cap] : x.captions };
  });
  const total = (l: any[]) => l.reduce((n, x) => n + charsNoSpace(x.narration), 0);
  const t = total(next), t0 = total(scenes);
  // 전체 길이가 기준을 벗어나게 되면 초안 유지
  if ((t > range.hi && t > t0) || (t < range.lo && t < t0)) return { scenes, changed: [] };
  return { scenes: next, changed };
}

export async function polishScript(c: any, s: Settings, out: any, range: { lo: number; hi: number }, feedback?: string | null): Promise<{ out: any; res: AskResult<any> } | null> {
  const skill = skillText('tpf-shorts-writer');
  if (!skill || !out?.scenes?.length) return null;
  const kind = VOICE[c.content_kind] ? c.content_kind : 'briefing';
  const res = await ask<any>({
    system: `당신은 숏폼 대본 편집자입니다. 아래 기준으로 초안을 소리 내어 읽으며 고칩니다.\n\n${skill}\n\n금지 표현: ${(s.banned_phrases || []).join(', ')}`,
    prompt: `종류: ${kind} — 말투: ${VOICE[kind]}
초안: ${JSON.stringify(out.scenes.map((x: any) => ({ id: x.id, beat: x.beat, narration: x.narration, caption: x.captions?.[0] || '', screen: x.on_screen?.headline || '' })))}
장면별로 이어 보게 할 이유: ${JSON.stringify((c.plan?.structure || []).map((x: any) => ({ id: x.id, keep: x.keep || '' })))}${feedback ? `\n운영자 지시(초안에 이미 반영됨 — 되돌리지 말 것): ${feedback.slice(0, 1200)}` : ''}

- 어색하거나 늘어지거나 앞뒤가 안 이어지는 문장만 고칩니다. 이미 좋은 장면은 그대로 둡니다.
- 사실 · 숫자 · 조건 · 기관 이름은 더하거나 빼거나 바꾸지 않습니다. 단정의 세기도 바꾸지 않습니다("대부분"을 "모두"로 바꾸지 않음).
- 전체 내레이션 공백 제외 ${range.lo}~${range.hi}자. caption 은 20자 이내.
JSON: { "scenes": [{ "id": "s1", "narration": "", "caption": "" }] }`,
    maxTokens: 4000, chain: s.llm_chain, task: 'polish', meta: { contentId: c.id, step: 'script' },
  });
  const m = mergePolish(out.scenes, res.data?.scenes, range);
  return { res, out: { ...out, scenes: m.scenes, total_chars: m.scenes.reduce((n: number, x: any) => n + charsNoSpace(x.narration), 0), polished: m.changed } };
}
