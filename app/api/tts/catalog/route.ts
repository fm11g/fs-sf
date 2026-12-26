import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { sbAdmin } from '@/lib/supabase/server';
import { hydrateEnv } from '@/lib/secrets';
import { FISH_MODELS, GOOGLE_KO_VOICES, OPENAI_TTS_MODELS, OPENAI_TTS_VOICES } from '@/worker/video/tts-core';

export const dynamic = 'force-dynamic';
/** 한국어 검색어 → Fish 태그 */
const TAGS: [RegExp, string][] = [[/^(남자|남성|남)$/, 'male'], [/^(여자|여성|여)$/, 'female'], [/^(뉴스|아나운서|앵커|나레이션|내레이션|성우)$/, 'narration'], [/^(광고|홍보)$/, 'advertisement'], [/^(차분|차분한|잔잔한)$/, 'calm'], [/^(대화|대화체)$/, 'conversational'], [/^(쇼츠|숏폼|릴스)$/, 'social-media'], [/^(젊은|청년)$/, 'young'], [/^(중년)$/, 'middle-aged'], [/^(노년|할아버지|할머니)$/, 'old']];

/**
 * 목소리 고르기 목록 (설정 › AI 목소리 · 편집기/작업대 '이 영상 목소리' 공용)
 *  ?provider=fish&scope=mine            내 Fish 보이스(복제 포함)
 *  ?provider=fish&scope=public&q=&gender=&page=  공개 Fish 보이스 (한국어 · 많이 쓰인 순)
 *  ?provider=fish&scope=used            광고에서 쓴 목소리
 *  ?provider=google                     Google 한국어 목소리 (키가 있으면 실시간 목록)
 *  ?provider=openai                     OpenAI 모델 · 목소리
 */
export async function GET(req: NextRequest) {
  const g = await guard(req, 'board');
  if (g.deny) return g.deny;
  await hydrateEnv(true);
  const sp = req.nextUrl.searchParams;
  const provider = sp.get('provider') || 'fish';
  try {
    if (provider === 'fish') {
      const key = process.env.FISH_AUDIO_API_KEY;
      if (!key) return NextResponse.json({ models: FISH_MODELS, voices: [], error: 'Fish Audio 키가 없습니다 → [연결·키]' });
      const scope = sp.get('scope') || 'mine', page = Math.max(1, Math.min(50, Number(sp.get('page')) || 1));
      const H = { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' as const, signal: AbortSignal.timeout(20_000) };
      const shape = (v: any) => ({
        id: v._id || v.id, name: v.title, desc: [...(v.tags || []).slice(0, 4), ...(v.languages || [])].join(' · '),
        preview: v.samples?.[0]?.audio || null, cover: v.cover_image ? (String(v.cover_image).startsWith('http') ? v.cover_image : `https://public-platform.r2.fish.audio/${v.cover_image}`) : null,
        uses: v.task_count ?? null, mine: scope === 'mine',
      });
      // 광고에서 쓴 적 있는 목소리 (최근 순)
      if (scope === 'used') {
        const { data } = await sbAdmin().from('ad_projects').select('voice:spec->voice').order('updated_at', { ascending: false }).limit(300);
        const seen = new Map<string, string>();
        for (const r of (data || []) as any[]) if (r.voice?.voice_id && !seen.has(r.voice.voice_id)) seen.set(r.voice.voice_id, r.voice.fish_voice_name || '');
        const voices = await Promise.all([...seen].slice(0, 20).map(async ([id, name]) => {
          const r = await fetch(`https://api.fish.audio/model/${encodeURIComponent(id)}`, H).catch(() => null), v: any = r?.ok ? await r.json().catch(() => null) : null;
          return v?.title ? { ...shape(v), id } : { id, name: name || id.slice(0, 10), desc: r?.status === 404 ? '지금은 쓸 수 없는 목소리' : '', gone: r?.status === 404 };
        }));
        return NextResponse.json({ models: FISH_MODELS, voices, more: false });
      }
      const get = async (x: Record<string, string>) => {
        const r = await fetch(`https://api.fish.audio/model?${new URLSearchParams({ page_size: '40', page_number: String(page), ...(scope === 'mine' ? { self: 'true' } : { language: 'ko', sort_by: 'task_count' }), ...x })}`, H);
        const j: any = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(`Fish Audio ${r.status}: ${j.message || j.detail || ''}${r.status === 401 ? ' — API 키 확인' : ''}`);
        return { items: (j.items || []) as any[], more: j.has_more ?? (j.items || []).length === 40 };
      };
      // 검색: 제목에 있는 말 + 성별 · 용도 낱말은 Fish 태그로도 찾아 합침
      const q = (sp.get('q') || '').trim().slice(0, 60), gender = ['male', 'female'].includes(sp.get('gender') || '') ? sp.get('gender')! : '';
      const words = q.split(/\s+/).filter(Boolean), tags = words.map((w) => TAGS.find(([re]) => re.test(w))?.[1]).filter(Boolean) as string[];
      const asks: Record<string, string>[] = !q ? [gender ? { tag: gender } : {}] : [{ title: q }, ...(tags.length ? [{ tag: tags[0] }] : []), ...words.filter((w) => words.length > 1 && !TAGS.some(([re]) => re.test(w))).slice(0, 2).map((w) => ({ title: w }))];
      try {
        const got = await Promise.all(asks.map(get)), m = new Map<string, any>();
        got.forEach((x, k) => x.items.forEach((v) => {
          const has = (t: string) => (v.tags || []).some((y: any) => String(y).toLowerCase() === t);
          if (gender && !has(gender)) return;
          if (k > 0 && !tags.every(has)) return; // 태그 · 낱말로 넓힌 결과는 나머지 조건도 맞을 때만
          if (!m.has(v._id || v.id)) m.set(v._id || v.id, v);
        }));
        return NextResponse.json({ models: FISH_MODELS, voices: [...m.values()].map(shape), more: got.some((x) => x.more) });
      } catch (e: any) { return NextResponse.json({ models: FISH_MODELS, voices: [], error: e.message }); }
    }
    if (provider === 'google') {
      const key = process.env.GOOGLE_TTS_API_KEY;
      if (key) {
        const r = await fetch(`https://texttospeech.googleapis.com/v1/voices?languageCode=ko-KR&key=${encodeURIComponent(key)}`, { cache: 'no-store' });
        const j: any = await r.json().catch(() => ({}));
        if (r.ok && Array.isArray(j.voices) && j.voices.length) {
          const rank = (n: string) => (/Chirp3-HD/.test(n) ? 0 : /Chirp/.test(n) ? 1 : /Neural2/.test(n) ? 2 : /Wavenet/.test(n) ? 3 : 4);
          const voices = j.voices.filter((v: any) => (v.languageCodes || []).includes('ko-KR'))
            .sort((a: any, b: any) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
            .map((v: any) => ({ id: v.name, name: `${v.name.replace('ko-KR-', '').replace(/-/g, ' ')} (${v.ssmlGender === 'FEMALE' ? '여' : v.ssmlGender === 'MALE' ? '남' : '-'})` }));
          return NextResponse.json({ voices, live: true });
        }
      }
      return NextResponse.json({ voices: GOOGLE_KO_VOICES.map((v) => ({ id: v.id, name: v.label })), live: false });
    }
    if (provider === 'openai') return NextResponse.json({ models: OPENAI_TTS_MODELS, voices: OPENAI_TTS_VOICES.map((v) => ({ id: v, name: v })) });
    return NextResponse.json({ voices: [] });
  } catch (e: any) {
    return NextResponse.json({ error: e.message, voices: [] }, { status: 500 });
  }
}
