/**
 * 새 신청(DB) 즉시 이메일 알림 (v50)
 *   홈페이지 Supabase leads INSERT → (sql/08 트리거 · pg_net) → 공장 /api/hooks/lead → 메일
 *   받는 사람: 설정 lead_notify_emails (비우면 notify_emails) · 끄기: lead_notify=false
 */
import { esc, h2, kv, layout, p, sendMail } from './email';
import { getSettings } from './settings';
import { sbAdmin } from './supabase/server';

const ENTRY_KO: Record<string, string> = { shorts: '숏폼', seo: '검색(SEO)', ads: '광고', social: 'SNS', blog: '블로그', referral: '다른 사이트', direct: '직접' };
const CH_KO: Record<string, string> = { youtube: '유튜브', instagram: '인스타그램', seo: '검색', ads: '광고', facebook: '페이스북', kakao: '카카오', blog: '블로그', referral: '다른 사이트', direct: '직접', factory: '숏폼' };
const fmtPhone = (v: string) => String(v || '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
const kst = (iso?: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(iso ? new Date(iso) : new Date());

export function leadEmail(l: any, adminUrl: string, test = false) {
  const entry = l.entry_type ? `${ENTRY_KO[l.entry_type] || l.entry_type}${l.entry_detail ? ` · ${l.entry_detail}` : ''}` : l.channel ? CH_KO[l.channel] || l.channel : '기록 없음';
  const subject = `${test ? '[시험] ' : ''}🔔 새 신청 · ${l.name || '이름 없음'} · ${l.fund_type || '자금 미정'} · ${entry.split(' · ')[0]}`;
  const journey = Array.isArray(l.journey) ? l.journey.slice(-6).map((j: any) => j.t || j.p).filter(Boolean) : [];
  const body = [
    p(`<b style="font-size:16px">${esc(l.name)}</b> ${l.company_name ? `· ${esc(l.company_name)}` : ''} — <a href="tel:${esc(l.phone)}" style="font-weight:800">${esc(fmtPhone(l.phone))}</a>`),
    kv([
      ['접수', kst(l.created_at)],
      ['필요 자금', l.fund_type],
      ['통화 가능', l.call_time],
      ['연매출', l.annual_sales],
      ['업태 · 연혁', [l.industry, l.biz_years].filter(Boolean).join(' · ')],
      ['지역', l.region],
      ['신용 · 연체', [l.credit_score, l.overdue && `연체·체납 ${l.overdue}`].filter(Boolean).join(' · ')],
      ['문의', l.message],
    ]),
    h2('어디서 · 무엇을 보고'),
    kv([
      ['유입', entry],
      ['신청한 페이지', [l.form_page_kind, l.form_page_title].filter(Boolean).join(' · ') || l.reception_location],
      ['본 정책자금', l.policy_title ? `${l.policy_title}${l.policy_code ? ` (#${l.policy_code})` : ''}` : null],
      ['숏폼 코드', l.track_code ? `#${l.track_code}` : null],
      ['방문 경로', journey.length ? journey.join(' → ') : null],
    ]),
    p('빠르게 연락할수록 상담 전환이 높습니다. 통화 가능 시간을 확인하고 연락해 주세요.', '#6b7594'),
  ].join('');
  const html = layout({
    title: `새 신청이 들어왔습니다 — ${l.name || ''}`,
    pre: `${l.fund_type || ''} · ${l.annual_sales || ''} · ${entry}`,
    badge: { text: test ? '시험 알림' : '새 신청', color: '#c0392b' },
    body,
    cta: adminUrl ? { label: '상담 관리에서 보기', url: `${adminUrl.replace(/\/$/, '')}/admin?q=${encodeURIComponent(l.phone || l.name || '')}` } : undefined,
    foot: '숏폼 공장 [설정 · 알림 › 새 신청 알림]에서 받는 사람을 바꾸거나 끌 수 있습니다.',
  });
  const text = [subject, `${l.name} ${fmtPhone(l.phone)} ${l.company_name || ''}`, `필요 자금: ${l.fund_type || '-'} · 연매출: ${l.annual_sales || '-'} · 통화: ${l.call_time || '-'}`, `유입: ${entry}`, l.policy_title ? `본 정책자금: ${l.policy_title}` : '', adminUrl ? `${adminUrl}/admin` : ''].filter(Boolean).join('\n');
  return { subject, html, text };
}

const seen = new Map<string, number>(); // 같은 신청 중복 발송 방지 (인스턴스 단위 · 10분)

export async function sendLeadAlert(l: any, o: { test?: boolean } = {}) {
  const s: any = await getSettings();
  if (s.lead_notify === false && !o.test) return { status: 'skipped', reason: '새 신청 알림 꺼짐' };
  const to = ((s.lead_notify_emails?.length ? s.lead_notify_emails : s.notify_emails) || []).map((x: string) => String(x).trim()).filter((x: string) => /.+@.+\..+/.test(x));
  if (!to.length) return { status: 'skipped', reason: '받는 사람 없음 — [설정 · 알림]에 이메일' };
  const key = String(l.id || `${l.phone}-${l.created_at}`);
  if (!o.test) {
    for (const [k, t] of seen) if (Date.now() - t > 600000) seen.delete(k);
    if (seen.has(key)) return { status: 'skipped', reason: '이미 보냄' };
    seen.set(key, Date.now());
  }
  const mail = leadEmail(l, String(s.tpf_admin_url || '').trim(), !!o.test);
  try {
    const via = await sendMail({ to, ...mail });
    await sbAdmin().from('notifications').insert({ event: 'lead_new', recipients: to, subject: mail.subject, status: 'sent' }).then(() => {}, () => {});
    return { status: 'sent', via, to };
  } catch (e: any) {
    await sbAdmin().from('notifications').insert({ event: 'lead_new', recipients: to, subject: mail.subject, status: 'failed', error: String(e.message).slice(0, 300) }).then(() => {}, () => {});
    return { status: 'failed', error: e.message };
  }
}
