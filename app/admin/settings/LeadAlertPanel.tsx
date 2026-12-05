'use client';
import { useEffect, useState } from 'react';

/** 설정 › 📧 이메일 알림 › 🔔 새 신청 즉시 알림 (홈페이지 Supabase 트리거 sql/08 → 공장 → 이메일) */
export default function LeadAlertPanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const [hook, setHook] = useState<{ url?: string; enabled?: boolean; err?: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState('');
  const post = async (action: string, extra: any = {}) => {
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
    return { r, j: await r.json().catch(() => ({})) };
  };
  const load = async () => {
    const { r, j } = await post('lead_hook_get');
    setHook(r.ok ? { url: j.url, enabled: j.enabled } : { err: j.error || j.message || `실패 (${r.status})` });
  };
  useEffect(() => { load(); }, []);
  const connect = async () => {
    setBusy('connect'); setMsg(null);
    const { r, j } = await post('lead_hook');
    setBusy('');
    setMsg(r.ok ? { ok: true, t: `연결됨 — 홈페이지에 신청이 들어오면 ${j.url} 로 알림 요청이 옵니다` } : { ok: false, t: j.diag ? `[${j.diag.code}] ${j.diag.title} — ${j.diag.steps?.[0] || ''}` : j.error || '실패' });
    load();
  };
  const test = async () => {
    setBusy('test'); setMsg(null);
    const { r, j } = await post('lead_test');
    setBusy('');
    const res = j.result || {};
    setMsg(r.ok && j.ok ? { ok: true, t: `시험 알림 발송 완료 (${res.via || ''}) → ${(res.to || []).join(', ')}` }
      : { ok: false, t: res.reason || res.error || j.error || j.message || (j.status === 401 ? '공장 키 불일치 — TPF_ADMIN_KEY 와 관리자 FACTORY_API_KEY 가 같은지 확인' : '실패') });
  };
  const on = v.lead_notify !== false;
  return (
    <div className="lead-alert">
      <h3 style={{ fontSize: 15, margin: '6px 0' }}>🔔 새 신청 즉시 알림 <span className="mute" style={{ fontWeight: 400, fontSize: 12 }}>홈페이지에 고객 DB 가 들어오는 순간 메일</span></h3>
      <div className="slot"><b>켜기</b><input type="checkbox" checked={on} onChange={(e) => setV({ ...v, lead_notify: e.target.checked })} style={{ justifySelf: 'start' }} /><span className="mute">신청자 · 연락처 · 필요 자금 · 연매출 · 유입(숏폼/검색…) · 본 정책자금 · [상담 관리에서 보기]</span></div>
      <div className="slot">
        <b>받는 이메일</b>
        <input placeholder={(v.notify_emails || []).join(', ') || 'sales@example.com'} defaultValue={(v.lead_notify_emails || []).join(', ')} onBlur={(e) => setV({ ...v, lead_notify_emails: e.target.value.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean) })} />
        <span className="mute">비우면 위 '받는 이메일'로 · 상담 담당자 메일을 따로 넣어도 됩니다</span>
      </div>
      <div className="slot">
        <b>홈페이지 연결</b>
        <span style={{ fontSize: 13 }}>
          {hook == null ? '확인 중…' : hook.err ? <span className="bad">{hook.err}</span> : hook.url ? <>✓ 연결됨 <code style={{ fontSize: 11 }}>{hook.url}</code>{hook.enabled === false ? ' (꺼짐)' : ''}</> : <span className="mute">아직 연결 안 됨</span>}
        </span>
        <span />
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
        <button className="pri" onClick={() => { onSave(); connect(); }} disabled={!!busy}>{busy === 'connect' ? '연결 중…' : '저장 + 홈페이지에 연결'}</button>
        <button onClick={test} disabled={!!busy}>{busy === 'test' ? '보내는 중…' : '시험 알림 보내기'}</button>
      </div>
      {msg && <p className={msg.ok ? 'ok' : 'bad'} style={{ fontSize: 13, margin: '4px 0' }}>{msg.ok ? '✓ ' : '✕ '}{msg.t}</p>}
      <p className="mute" style={{ fontSize: 12 }}>
        처음 한 번: ① 홈페이지 Supabase 에 <b>sql/08_lead_notify.sql</b> 실행 (사이트 관리자 묶음) → ② [저장 + 홈페이지에 연결] → ③ [시험 알림 보내기].
        메일 발송은 [연결·키 › 이메일 알림](Gmail 앱 비밀번호 또는 Resend)을 씁니다. 알림이 실패해도 신청 저장에는 영향이 없습니다.
      </p>
    </div>
  );
}
