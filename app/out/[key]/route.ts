import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/settings';
import { SITE_LINK_KEYS, siteLink, type SiteLinkKey } from '@/lib/site-links';

export const dynamic = 'force-dynamic';

/** /out/info · /out/landings → 설정한 바깥 주소로 (관리자 상단 링크) */
export async function GET(req: NextRequest, { params }: { params: { key: string } }) {
  if (!(SITE_LINK_KEYS as readonly string[]).includes(params.key)) return new NextResponse('Not found', { status: 404 });
  const url = siteLink(await getSettings(), params.key as SiteLinkKey);
  return NextResponse.redirect(url.startsWith('/') ? new URL(url, req.nextUrl.origin) : url, 302);
}
