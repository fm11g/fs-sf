/**
 * 업로드 썸네일 — 공장(Vercel)과 워커 공용 (순수 fetch)
 *  design.thumb = { url, source, at, by, yt, ig }
 *   url     1080×1920 JPEG (공개 주소)
 *   source  still(렌더 정지 화면) · frame(영상에서 고른 화면) · upload(직접 올림) · cover(제목 얹은 카드)
 *   yt/ig   false 면 그 채널엔 적용 안 함 (기본 둘 다 적용)
 */
export type ThumbChoice = { url: string; source: 'still' | 'frame' | 'upload' | 'cover'; at?: string; by?: string; yt?: boolean; ig?: boolean; frame_sec?: number; title?: string };
export const THUMB_SOURCE_KO: Record<string, string> = { still: '렌더 정지 화면', frame: '영상에서 고른 화면', upload: '직접 올린 이미지', cover: '썸네일 카드' };

/** 채널별 최종 썸네일 — 고른 게 없으면 유튜브는 자동(null), 인스타는 렌더 첫 정지 화면 */
export function thumbFor(c: any, ch: 'youtube' | 'instagram'): string | null {
  const t: ThumbChoice | undefined = c?.design?.thumb;
  if (t?.url && (ch === 'youtube' ? t.yt !== false : t.ig !== false)) return t.url;
  return ch === 'instagram' ? c?.thumbnail_url || c?.images?.[0]?.url || null : null;
}

/** 유튜브 썸네일 설정 (thumbnails.set) — 리프레시 토큰으로 직접 호출. 쇼츠는 처리 완료 후에만 적용됨 */
export async function ytSetThumbnail(o: { clientId: string; clientSecret: string; refreshToken: string; videoId: string; imageUrl: string; waitProcessing?: boolean }) {
  const tk = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: o.clientId, client_secret: o.clientSecret, refresh_token: o.refreshToken, grant_type: 'refresh_token' }),
  });
  const tj: any = await tk.json().catch(() => ({}));
  if (!tk.ok || !tj.access_token) throw new Error(`유튜브 인증 실패: ${tj.error_description || tj.error || tk.status} — [유튜브 계정 연결]을 다시 하세요`);
  const auth = { authorization: `Bearer ${tj.access_token}` };
  if (o.waitProcessing) {
    for (let i = 0; i < 24; i++) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=processingDetails,status&id=${encodeURIComponent(o.videoId)}`, { headers: auth });
      const j: any = await r.json().catch(() => ({}));
      const st = j.items?.[0]?.processingDetails?.processingStatus || j.items?.[0]?.status?.uploadStatus;
      if (st === 'succeeded' || st === 'processed') break;
      if (st === 'failed' || st === 'rejected' || st === 'terminated') throw new Error(`유튜브 처리 실패 (${st})`);
      await new Promise((res) => setTimeout(res, 10000));
    }
  }
  const img = await fetch(o.imageUrl);
  if (!img.ok) throw new Error(`썸네일 이미지를 받지 못했습니다 (${img.status})`);
  const buf = Buffer.from(await img.arrayBuffer());
  const mime = (img.headers.get('content-type') || 'image/jpeg').split(';')[0];
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(o.videoId)}&uploadType=media`, {
    method: 'POST', headers: { ...auth, 'content-type': /png/.test(mime) ? 'image/png' : 'image/jpeg' }, body: buf,
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = j.error?.message || r.status;
    const hint = r.status === 403 ? ' — 채널 맞춤 썸네일 권한 필요 (YouTube Studio › 설정 › 채널 › 기능 사용 자격 › 휴대전화 인증)'
      : r.status === 429 ? ' — 최근 썸네일을 너무 많이 올렸습니다. 잠시 뒤 [유튜브에 다시 적용]'
      : r.status === 400 ? ' — 이미지 형식/크기 확인 (JPG·PNG)' : '';
    throw new Error(`유튜브 썸네일 실패: ${m}${hint}`);
  }
  return { ok: true, url: j.items?.[0]?.maxres?.url || j.items?.[0]?.high?.url || j.items?.[0]?.default?.url || null };
}
