import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { hydrateEnv } from '@/lib/secrets';

export const dynamic = 'force-dynamic';
const API = 'https://api.elevenlabs.io';

async function el(path: string, init?: RequestInit) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw Object.assign(new Error('ElevenLabs API 키가 없습니다 → [연결·키] > AI 목소리'), { status: 400 });
  const r = await fetch(`${API}${path}`, { ...init, headers: { 'xi-api-key': key, 'content-type': 'application/json', ...(init?.headers || {}) }, cache: 'no-store' });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j?.detail?.message || j?.detail?.status || (typeof j?.detail === 'string' ? j.detail : '') || r.statusText;
    throw Object.assign(new Error(`ElevenLabs ${r.status}: ${m}${r.status === 401 ? ' — API 키 확인 (키 권한에 Voices · Models 읽기가 있어야 함)' : ''}`), { status: r.status });
  }
  return j;
}

/**
 * ElevenLabs 목록 (설정 > AI 목소리 · 편집기 목소리 고르기)
 *  ?kind=models            TTS 가능한 모델 (한국어 지원 여부 포함)
 *  ?kind=voices            내 보이스 라이브러리
 *  ?kind=shared&q=&gender= 공개 보이스 라이브러리 (기본 한국어)
 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'board');
  if (g.deny) return g.deny;
  await hydrateEnv(true);
  const sp = req.nextUrl.searchParams;
  const kind = sp.get('kind') || 'voices';
  try {
    if (kind === 'models') {
      const j = await el('/v1/models');
      const models = (Array.isArray(j) ? j : []).filter((m: any) => m.can_do_text_to_speech).map((m: any) => ({
        id: m.model_id, name: m.name, desc: String(m.description || '').slice(0, 160),
        ko: (m.languages || []).some((l: any) => /^ko/i.test(l.language_id || '')), langs: (m.languages || []).length,
        cost: m.model_rates?.character_cost_multiplier ?? null, maxChars: m.maximum_text_length_per_request ?? null,
      }));
      return NextResponse.json({ models });
    }
    if (kind === 'shared') {
      const q = new URLSearchParams({ page_size: '30', language: sp.get('lang') || 'ko' });
      if (sp.get('q')) q.set('search', sp.get('q')!);
      if (sp.get('gender')) q.set('gender', sp.get('gender')!);
      if (sp.get('use')) q.set('use_cases', sp.get('use')!);
      const j = await el(`/v1/shared-voices?${q}`);
      const voices = (j.voices || []).map((v: any) => ({
        id: v.voice_id, owner: v.public_owner_id, name: v.name, preview: v.preview_url, gender: v.gender, age: v.age, accent: v.accent,
        desc: [v.descriptive, v.use_case, v.category].filter(Boolean).join(' · '), lang: v.language, uses: v.cloned_by_count ?? v.usage_character_count_1y ?? null,
      }));
      return NextResponse.json({ voices });
    }
    const j = await el('/v1/voices');
    const voices = (j.voices || []).map((v: any) => ({
      id: v.voice_id, name: v.name, preview: v.preview_url, category: v.category,
      desc: Object.values(v.labels || {}).filter(Boolean).join(' · '),
    }));
    return NextResponse.json({ voices });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status && e.status < 500 ? e.status : 500 });
  }
}

/** { action: 'add', owner, id, name } 공개 보이스를 내 라이브러리에 추가 → voice_id (그래야 TTS 에 쓸 수 있음) */
export async function POST(req: NextRequest) {
  const g = await guard(req, 'settings', 'work');
  if (g.deny) return g.deny;
  await hydrateEnv(true);
  const b = await req.json().catch(() => ({}));
  if (b.action !== 'add' || !b.owner || !b.id) return NextResponse.json({ error: 'owner · id 필요' }, { status: 400 });
  try {
    const j = await el(`/v1/voices/add/${encodeURIComponent(b.owner)}/${encodeURIComponent(b.id)}`, { method: 'POST', body: JSON.stringify({ new_name: String(b.name || 'TPF voice').slice(0, 60) }) });
    return NextResponse.json({ ok: true, voice_id: j.voice_id || b.id });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: e.status && e.status < 500 ? e.status : 500 });
  }
}
