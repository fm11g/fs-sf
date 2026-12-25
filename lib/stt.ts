import { hydrateEnv } from './secrets';
import { logUsage } from './usage';
import type { Seg } from '@/worker/video/ad-core';

/** 음성 → 대본. Fish Audio 먼저, 안 되면 OpenAI Whisper (연결 · 키에 있는 것) */
export async function transcribe(audio: Blob, name: string, log: { refId: string; by: string; sec?: number }): Promise<{ segs: Seg[]; via: string }> {
  await hydrateEnv(true);
  const fails: string[] = [], use = async (platform: string, model: string, sec: number, ms: number) => logUsage([{ kind: 'stt', platform, model, price_key: model, units: sec / 60, unit: '분', ms }], { task: 'ad_script', refTable: 'ad_projects', refId: log.refId, by: log.by });
  const clean = (xs: any[]): Seg[] => xs.map((s) => ({ start: Number(s.start || 0), end: Number(s.end || s.start || 0), text: String(s.text || '').trim() })).filter((s) => s.text);
  if (process.env.FISH_AUDIO_API_KEY) {
    try {
      const t0 = Date.now(), fd = new FormData();
      fd.append('audio', audio, name); fd.append('language', 'ko'); fd.append('ignore_timestamps', 'false');
      const r = await fetch('https://api.fish.audio/v1/asr', { method: 'POST', headers: { Authorization: `Bearer ${process.env.FISH_AUDIO_API_KEY}` }, body: fd, signal: AbortSignal.timeout(120_000) });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok && j.text) { await use('fish', 'asr', Number(j.duration || log.sec || 0), Date.now() - t0); return { via: 'fish', segs: clean(j.segments?.length ? j.segments : [{ start: 0, end: j.duration, text: j.text }]) }; }
      fails.push(`Fish Audio: ${r.ok ? '말소리를 찾지 못함' : `${r.status} ${j.message || j.detail || ''}`}`);
    } catch (e: any) { fails.push(`Fish Audio: ${e.message}`); }
  }
  if (process.env.OPENAI_API_KEY) {
    try {
      const t0 = Date.now(), fd = new FormData();
      fd.append('file', audio, name); fd.append('model', 'whisper-1'); fd.append('language', 'ko'); fd.append('response_format', 'verbose_json');
      const r = await fetch(`${(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: fd, signal: AbortSignal.timeout(120_000) });
      const j: any = await r.json().catch(() => ({}));
      if (r.ok && j.text) { await use('openai', 'whisper-1', Number(j.duration || log.sec || 0), Date.now() - t0); return { via: 'openai', segs: clean(j.segments || [{ start: 0, text: j.text }]) }; }
      fails.push(`OpenAI: ${r.ok ? '말소리를 찾지 못함' : `${r.status} ${j.error?.message || ''}`}`);
    } catch (e: any) { fails.push(`OpenAI: ${e.message}`); }
  }
  throw new Error(fails.length ? `대본을 추출하지 못했습니다. ${fails.join(' / ')}` : '음성 인식 키가 없습니다 → [연결 · 키]에 Fish Audio 또는 OpenAI 키를 넣어 주세요');
}
