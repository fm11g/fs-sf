import { NextRequest, NextResponse } from 'next/server';
import { guard } from '@/lib/auth';
import { hydrateEnv } from '@/lib/secrets';
import { FISH_MODELS, GOOGLE_KO_VOICES, OPENAI_TTS_MODELS, OPENAI_TTS_VOICES } from '@/worker/video/tts-core';

export const dynamic = 'force-dynamic';

/**
 * 목소리 고르기 목록 (설정 › AI 목소리 · 편집기/작업대 '이 영상 목소리' 공용)
 *  ?provider=fish&scope=mine            내 Fish 보이스(복제 포함)
 *  ?provider=fish&scope=public&q=       공개 Fish 보이스 (한국어 · 많이 쓰인 순)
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
      const scope = sp.get('scope') || 'mine';
      const q = new URLSearchParams({ page_size: '40', page_number: '1' });
      if (scope === 'mine') q.set('self', 'true');
      else { q.set('language', 'ko'); q.set('sort_by', 'task_count'); if (sp.get('q')) q.set('title', sp.get('q')!); }
      const r = await fetch(`https://api.fish.audio/model?${q}`, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) return NextResponse.json({ models: FISH_MODELS, voices: [], error: `Fish Audio ${r.status}: ${j.message || j.detail || ''}${r.status === 401 ? ' — API 키 확인' : ''}` });
      const voices = (j.items || []).map((v: any) => ({
        id: v._id || v.id, name: v.title, desc: [...(v.tags || []).slice(0, 4), ...(v.languages || [])].join(' · '),
        preview: v.samples?.[0]?.audio || null, cover: v.cover_image ? (String(v.cover_image).startsWith('http') ? v.cover_image : `https://public-platform.r2.fish.audio/${v.cover_image}`) : null,
        uses: v.task_count ?? null, mine: scope === 'mine',
      }));
      return NextResponse.json({ models: FISH_MODELS, voices });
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
